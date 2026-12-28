import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'
import type { FlagshipKind } from '../../../sim/types.ts'
import { type Shapes, shapesOf } from '../dressing.ts'
import type { HullLayer, Nozzle } from '../hulls/fittings.ts'
import { carve, dropUnused, layersOf, type Piece, sphereAround } from './carving.ts'
import { TITAN_SCALE, TITANS } from './index.ts'

// Everything about a flagship that takes long but needs no graphics card. It can be done on
// another thread, and what comes back from there are plain lists of numbers.

export interface Order {
  kind: FlagshipKind
  /** For every distance the hull is seen from, how coarse it may be in meters. */
  cells: readonly number[]
}

/** One value per corner, or a few of them. */
interface Strand {
  values: Float32Array<ArrayBuffer>
  size: number
}

interface Ball {
  center: number[]
  radius: number
}

export interface Parcel {
  shapes: Partial<Record<HullLayer, Record<string, Strand>>>
  views: Piece[][]
  spheres: Ball[]
  nozzles: Ball[]
}

export interface Body {
  shapes: Shapes
  /** The same pieces once for every distance. */
  views: Piece[][]
  spheres: Sphere[]
  nozzles: Nozzle[]
}

export function raise({ kind, cells }: Order): Parcel {
  const { build, pieces, pieceAt } = TITANS[kind]
  const { ship, nozzles } = build()
  const shapes = shapesOf(ship)
  const views = cells.map((cell) => carve(ship, shapes, { cell: cell / TITAN_SCALE, pieces, pieceAt }))
  dropUnused(shapes, views)
  for (const shape of Object.values(shapes)) shape.scale(TITAN_SCALE, TITAN_SCALE, TITAN_SCALE)
  return {
    shapes: Object.fromEntries(layersOf(shapes).map(([layer, shape]) => [layer, strandsOf(shape)])),
    views,
    spheres: views[0].map((piece) => sphereAround(shapes, piece)).map(({ center, radius }) => ({ center: center.toArray(), radius })),
    nozzles: nozzles.map(({ position, radius }) => ({ center: position.clone().multiplyScalar(TITAN_SCALE).toArray(), radius: radius * TITAN_SCALE })),
  }
}

const strandsOf = (shape: BufferGeometry): Record<string, Strand> =>
  Object.fromEntries(Object.entries(shape.attributes).map(([name, { array, itemSize }]) => [name, { values: array as Strand['values'], size: itemSize }]))

/** Whatever changes hands without being copied. */
export const buffersOf = ({ shapes, views }: Parcel): ArrayBufferLike[] => [
  ...Object.values(shapes).flatMap((strands) => Object.values(strands).map(({ values }) => values.buffer)),
  ...views.flat().flatMap((piece) => Object.values(piece).map(({ buffer }) => buffer)),
]

function shapeFrom(strands: Record<string, Strand>): BufferGeometry {
  const shape = new BufferGeometry()
  for (const [name, { values, size }] of Object.entries(strands)) shape.setAttribute(name, new BufferAttribute(values, size))
  return shape
}

export const unpack = ({ shapes, views, spheres, nozzles }: Parcel): Body => ({
  shapes: Object.fromEntries(Object.entries(shapes).map(([layer, strands]) => [layer, shapeFrom(strands)])),
  views,
  spheres: spheres.map(({ center, radius }) => new Sphere(new Vector3().fromArray(center), radius)),
  nozzles: nozzles.map(({ center, radius }) => ({ position: new Vector3().fromArray(center), radius })),
})
