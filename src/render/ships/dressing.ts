import { BufferAttribute, BufferGeometry, type Material } from 'three'
import type { Finishes } from './finish/finishes.ts'
import type { HullBox, HullLayer } from './hulls/fittings.ts'
import { simplify } from './kit/simplify.ts'
import { overlay, type ShipPart, solid } from './ship-parts.ts'

// Brings the shapes of a machine together with what they are made of.

const LAYERS: readonly HullLayer[] = ['paint', 'decks', 'works', 'metal', 'glow', 'glass']
/** Brightness of the lamps on a hull. */
export const LAMP_POWER = 3.2

/** One shape per material. Hardly any part needs all of them. */
export type Shapes = Partial<Record<HullLayer, BufferGeometry>>

export const shapesOf = (box: HullBox): Shapes => Object.fromEntries(LAYERS.filter((layer) => box.has(layer)).map((layer) => [layer, box.take(layer)]))

/** Shapes made of some corners of others, which takes hardly any memory. */
function reduced(shapes: Shapes, choose: (layer: HullLayer, shape: BufferGeometry) => Uint32Array): Shapes {
  const far: Shapes = {}
  for (const [layer, shape] of Object.entries(shapes) as [HullLayer, BufferGeometry][]) {
    const corners = choose(layer, shape)
    if (corners.length > 0) far[layer] = sharing(shape, corners)
  }
  return far
}

function sharing(shape: BufferGeometry, corners: Uint32Array): BufferGeometry {
  const part = new BufferGeometry()
  for (const [name, attribute] of Object.entries(shape.attributes)) part.setAttribute(name, attribute)
  return part.setIndex(new BufferAttribute(corners, 1))
}

/** The same shapes without everything smaller than this many meters, for a look from far away. */
export const thinned = (box: HullBox, shapes: Shapes, least: number): Shapes => reduced(shapes, (layer) => box.large(layer, least))

/** The same shapes rounded off to a grid. Lamps keep their shape, because they are what is seen from the farthest. */
export const coarsened = (box: HullBox, shapes: Shapes, cell: number): Shapes =>
  reduced(shapes, (layer, shape) => (layer === 'glow' ? box.large(layer, 0) : cornersOf(shape, box.starts(layer), cell)))

/** The same for a shape without any parts. */
export const coarse = (shape: BufferGeometry, cell: number): BufferGeometry => sharing(shape, cornersOf(shape, [0, shape.getAttribute('position').count], cell))

const cornersOf = (shape: BufferGeometry, starts: readonly number[], cell: number): Uint32Array =>
  new Uint32Array(simplify(shape.getAttribute('position').array, shape.getAttribute('normal').array, starts, cell))

/** Shapes that throw shade. */
export const solidsOf = ({ paint, decks, works, metal }: Shapes): BufferGeometry[] => [paint, decks, works, metal].filter((shape) => shape !== undefined)

export function dress({ paint, decks, works, metal, glow, glass }: Shapes, coat: Record<'armor' | 'decks', Material>, finishes: Pick<Finishes, 'works' | 'metal' | 'glass'>, light: Material): ShipPart[] {
  return [
    ...(paint ? [solid(paint, coat.armor)] : []),
    ...(decks ? [solid(decks, coat.decks)] : []),
    ...(works ? [solid(works, finishes.works)] : []),
    ...(metal ? [solid(metal, finishes.metal)] : []),
    ...(glow ? [overlay(glow, light)] : []),
    ...(glass ? [overlay(glass, finishes.glass, 2)] : []),
  ]
}
