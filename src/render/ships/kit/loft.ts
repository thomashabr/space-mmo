import { BufferAttribute, BufferGeometry, MathUtils, Vector3 } from 'three'
import type { Skin } from './skin.ts'

/** One closed outline. All ribs of a body need the same number of points. */
export type Rib = Vector3[]

const SMOOTHEST_CREASE = Math.cos(MathUtils.degToRad(24))

/** Stretches a skin over ribs. Shallow angles turn smooth, steep ones stay as crisp edges. */
export const loft = (ribs: Rib[]): BufferGeometry => wrap(ribs, { lids: true, inside: false })

/** A passage seen from the inside, open at both ends. */
export const tunnel = (ribs: Rib[]): BufferGeometry => wrap(ribs, { lids: false, inside: true })

/** A ring that bites its own tail: the last rib joins the first one. */
export const loop = (ribs: Rib[]): BufferGeometry => wrap([...ribs, ribs[0]], { lids: false, inside: false })

function wrap(ribs: Rib[], { lids, inside }: { lids: boolean; inside: boolean }): BufferGeometry {
  const points = ribs.flat()
  const sides = ribs[0].length
  const walls: number[][] = []
  for (let row = 0; row < ribs.length - 1; row++) {
    for (let side = 0; side < sides; side++) {
      const near = row * sides + side
      const nearNext = row * sides + ((side + 1) % sides)
      walls.push([near, nearNext, near + sides], [nearNext, nearNext + sides, near + sides])
    }
  }
  const last = (ribs.length - 1) * sides
  const ends: number[][] = []
  for (let i = 1; i < sides - 1; i++) ends.push([0, i + 1, i], [last, last + i, last + i + 1])
  // The outline may run either way round, and only the sign of the volume tells which side is out.
  const facesOut = signedVolume(points, [...walls, ...ends]) > 0
  const faces = lids ? [...walls, ...ends] : walls
  if (facesOut === inside) for (const face of faces) face.reverse()
  return createCreased(points, faces)
}

function signedVolume(points: Vector3[], faces: number[][]): number {
  const cross = new Vector3()
  return faces.reduce((sum, [a, b, c]) => sum + points[a].dot(cross.crossVectors(points[b], points[c])), 0)
}

/** Neighbouring faces blend into each other unless there is an edge between them. */
function createCreased(points: Vector3[], faces: number[][]): BufferGeometry {
  const edge = new Vector3()
  const facings = faces.map(([a, b, c]) =>
    new Vector3().subVectors(points[b], points[a]).cross(edge.subVectors(points[c], points[a])).normalize(),
  )
  const facesAt: number[][] = points.map(() => [])
  faces.forEach((face, i) => face.forEach((corner) => facesAt[corner].push(i)))
  const positions = new Float32Array(faces.length * 9)
  const normals = new Float32Array(faces.length * 9)
  const normal = new Vector3()
  faces.forEach((face, i) =>
    face.forEach((corner, k) => {
      normal.set(0, 0, 0)
      for (const other of facesAt[corner]) {
        if (facings[other].dot(facings[i]) > SMOOTHEST_CREASE) normal.add(facings[other])
      }
      points[corner].toArray(positions, i * 9 + k * 3)
      normal.normalize().toArray(normals, i * 9 + k * 3)
    }),
  )
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(positions, 3))
    .setAttribute('normal', new BufferAttribute(normals, 3))
}

/** Regular outline around the Z axis. A higher `square` pushes it from a circle towards a box. */
export function tubeRib(center: Vector3, radius: number, sides: number, square = 0): Rib {
  return Array.from({ length: sides }, (_, i) => {
    const angle = ((i + 0.5) / sides) * Math.PI * 2
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const stretch = 1 + square * (1 / Math.max(Math.abs(cos), Math.abs(sin)) - 1)
    return new Vector3(center.x + cos * radius * stretch, center.y + sin * radius * stretch, center.z)
  })
}

/** The inner body the armor is bolted to: a skin sunk by `depth` between two positions. */
export function coreOf(skin: Skin, from: number, to: number, depth: number, rows = 24, sides = 36): BufferGeometry {
  const inner = skin.raised(() => -depth)
  return loft(
    Array.from({ length: rows }, (_, row) => {
      const u = MathUtils.lerp(from, to, row / (rows - 1))
      return Array.from({ length: sides }, (__, side) => inner.at(u, ((side + 0.5) / sides) * 360 - 180))
    }),
  )
}
