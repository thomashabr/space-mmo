import { type BufferGeometry, CatmullRomCurve3, TubeGeometry, Vector3 } from 'three'
import { loft, loop, type Rib, tubeRib } from './loft.ts'

// Small mechanical parts. All of them are built around the origin and moved into place.

/** Gives every triangle corners of its own. Only parts that agree on this can be merged. */
export const unpacked = (part: BufferGeometry): BufferGeometry => (part.index ? part.toNonIndexed() : part)

/** A body turned on a lathe around the Z axis, described by pairs of position and radius. */
export const turned = (profile: readonly (readonly [number, number])[], sides = 20): BufferGeometry =>
  loft(profile.map(([z, radius]) => tubeRib(new Vector3(0, 0, z), radius, sides)))

/** A ring around the Z axis one can look and reach through. The profile runs once around its thickness. */
export const hoop = (profile: readonly (readonly [number, number])[], sides = 32): BufferGeometry =>
  loop(profile.map(([z, radius]) => tubeRib(new Vector3(0, 0, z), radius, sides)))

/** A chamfered box. `taper` shrinks its far end. */
export function block(width: number, height: number, length: number, bevel = 0.02, taper = 1): BufferGeometry {
  const rib = (z: number, inset: number, scale: number): Rib => {
    const x = (width / 2) * scale - inset
    const y = (height / 2) * scale - inset
    return [
      [x, y - bevel], [x - bevel, y], [bevel - x, y], [-x, y - bevel],
      [-x, bevel - y], [bevel - x, -y], [x - bevel, -y], [x, bevel - y],
    ].map(([px, py]) => new Vector3(px, py, z))
  }
  const end = length / 2
  return loft([rib(-end, bevel, 1), rib(bevel - end, 0, 1), rib(end - bevel, 0, taper), rib(end, bevel, taper)])
}

/** A bent pipe or cable through the given points. */
export function pipe(points: Vector3[], radius: number, sides = 6): BufferGeometry {
  const path = new CatmullRomCurve3(points, false, 'centripetal')
  // Thick pipes belong to large things seen from afar.
  const pieces = Math.max(2, Math.ceil(path.getLength() / Math.max(0.2, radius * 1.2)))
  return new TubeGeometry(path, pieces, radius, sides, false).toNonIndexed()
}

/** A straight girder between two points. */
export function beam(from: Vector3, to: Vector3, width: number, height: number): BufferGeometry {
  const middle = new Vector3().addVectors(from, to).divideScalar(2)
  return block(width, height, from.distanceTo(to), Math.min(width, height) * 0.2)
    .lookAt(new Vector3().subVectors(to, from))
    .translate(middle.x, middle.y, middle.z)
}

/** A cannon barrel with its muzzle at the origin, reaching back along the Z axis. Cooling fins sit in the middle. */
export function gunBarrel(length: number, radius: number, fins: number): BufferGeometry[] {
  const wide = radius * 1.45
  const tube = turned(
    [
      [0, radius * 0.9], [0, wide], [radius * 5, wide], [radius * 5.3, radius], [radius * 6.7, radius], [radius * 7, wide],
      [radius * 8.4, wide], [radius * 8.7, radius * 0.85], [length, radius],
    ],
    14,
  )
  const spacing = radius * 2.7
  const first = length * 0.43
  const rings = Array.from({ length: fins }, (_, i) => {
    const z = first + i * spacing
    return turned([[z, radius * 0.8], [z, radius * 1.6], [z + spacing / 2, radius * 1.6], [z + spacing / 2, radius * 0.8]], 14)
  })
  return [tube, ...rings]
}

/** Copies of one part arranged in a circle around the Z axis. */
export const around = (part: BufferGeometry, count: number, from = 0): BufferGeometry[] =>
  Array.from({ length: count }, (_, i) => part.clone().rotateZ(from + (i / count) * Math.PI * 2))

/** A hydraulic rod: a thick sleeve with a thinner polished rod sliding in it. */
export function piston(from: Vector3, to: Vector3, radius: number): { sleeve: BufferGeometry; rod: BufferGeometry } {
  const length = from.distanceTo(to)
  const middle = length * 0.55
  const sleeve = turned([[0, radius * 0.7], [0.02, radius], [middle - 0.03, radius], [middle, radius * 0.8]], 10)
  const rod = turned([[middle * 0.8, radius * 0.5], [length, radius * 0.5]], 8)
  for (const part of [sleeve, rod]) {
    part.lookAt(new Vector3().subVectors(to, from)).translate(from.x, from.y, from.z)
  }
  return { sleeve, rod }
}
