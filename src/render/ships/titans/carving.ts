import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'
import type { Shapes } from '../dressing.ts'
import type { HullBox, HullLayer } from '../hulls/fittings.ts'
import { simplify } from '../kit/simplify.ts'

// Cuts a hull into the pieces it breaks into one day. They are lists of triangles that share
// all of their corners with the whole hull, so they take hardly any memory.

/** The corners of one piece, for every material it is made of. */
export type Piece = Partial<Record<HullLayer, Uint32Array>>

export const layersOf = (shapes: Shapes): [HullLayer, BufferGeometry][] => Object.entries(shapes) as [HullLayer, BufferGeometry][]

const everyCorner = (count: number): number[] => Array.from({ length: count }, (_, i) => i)

interface Cut {
  /** Size of the grid that everything is rounded off to. 0 leaves the hull as it is. */
  cell: number
  pieces: number
  pieceAt: (point: Vector3) => number
}

/** Lamps are never rounded off: thousands of windows are what makes a hull look large from afar. */
export function carve(ship: HullBox, shapes: Shapes, { cell, pieces, pieceAt }: Cut): Piece[] {
  const carved = Array.from({ length: pieces }, (): Piece => ({}))
  const middle = new Vector3()
  const corner = new Vector3()
  for (const [layer, shape] of layersOf(shapes)) {
    const position = shape.getAttribute('position')
    const isWhole = cell === 0 || layer === 'glow'
    const corners = isWhole ? everyCorner(position.count) : simplify(position.array, shape.getAttribute('normal').array, ship.starts(layer), cell)
    const sorted: number[][] = carved.map(() => [])
    for (let i = 0; i < corners.length; i += 3) {
      middle.set(0, 0, 0)
      for (let k = 0; k < 3; k++) middle.add(corner.fromBufferAttribute(position, corners[i + k]))
      sorted[pieceAt(middle.divideScalar(3))].push(corners[i], corners[i + 1], corners[i + 2])
    }
    sorted.forEach((own, i) => {
      if (own.length > 0) carved[i][layer] = new Uint32Array(own)
    })
  }
  return carved
}

/** Throws away every corner that none of the views needs. */
export function dropUnused(shapes: Shapes, views: readonly Piece[][]): void {
  for (const [layer, shape] of layersOf(shapes)) {
    const lists = views.flat().flatMap((piece) => piece[layer] ?? [])
    const { count } = shape.getAttribute('position')
    const place = new Int32Array(count).fill(-1)
    const used: number[] = []
    for (const list of lists) {
      for (let i = 0; i < list.length; i++) {
        const corner = list[i]
        if (place[corner] < 0) place[corner] = used.push(corner) - 1
        list[i] = place[corner]
      }
    }
    for (const [name, attribute] of Object.entries(shape.attributes)) {
      const { array, itemSize } = attribute
      const kept = new Float32Array(used.length * itemSize)
      used.forEach((corner, i) => {
        for (let k = 0; k < itemSize; k++) kept[i * itemSize + k] = array[corner * itemSize + k]
      })
      shape.setAttribute(name, new BufferAttribute(kept, itemSize))
    }
  }
}

/** The smallest sphere around the middle of a piece that everything of it fits into. */
export function sphereAround(shapes: Shapes, piece: Piece): Sphere {
  const box = new Box3()
  const corner = new Vector3()
  const visit = (look: () => void): void => {
    for (const [layer, shape] of layersOf(shapes)) {
      const position = shape.getAttribute('position')
      for (const i of piece[layer] ?? []) {
        corner.fromBufferAttribute(position, i)
        look()
      }
    }
  }
  visit(() => box.expandByPoint(corner))
  const sphere = new Sphere(box.getCenter(new Vector3()), 0)
  visit(() => (sphere.radius = Math.max(sphere.radius, sphere.center.distanceTo(corner))))
  return sphere
}

/** `sphere` tells when the piece is out of sight. Otherwise the whole hull would decide about that. */
export function cutOut(shapes: Shapes, piece: Piece, sphere: Sphere): Shapes {
  const cut: Shapes = {}
  for (const [layer, shape] of layersOf(shapes)) {
    const corners = piece[layer]
    if (!corners) continue
    const part = new BufferGeometry()
    for (const [name, attribute] of Object.entries(shape.attributes)) part.setAttribute(name, attribute)
    part.boundingSphere = sphere.clone()
    cut[layer] = part.setIndex(new BufferAttribute(corners, 1))
  }
  return cut
}
