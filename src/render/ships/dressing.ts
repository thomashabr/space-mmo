import { BufferAttribute, BufferGeometry, type Material } from 'three'
import type { Finishes } from './finish/finishes.ts'
import type { HullBox, HullLayer } from './hulls/fittings.ts'
import { overlay, type ShipPart, solid } from './ship-parts.ts'

// Brings the shapes of a machine together with what they are made of.

const LAYERS: readonly HullLayer[] = ['paint', 'decks', 'works', 'metal', 'glow', 'glass']
/** Brightness of the lamps on a hull. */
export const LAMP_POWER = 3.2

/** One shape per material. Hardly any part needs all of them. */
export type Shapes = Partial<Record<HullLayer, BufferGeometry>>

export const shapesOf = (box: HullBox): Shapes => Object.fromEntries(LAYERS.filter((layer) => box.has(layer)).map((layer) => [layer, box.take(layer)]))

/** The same shapes without everything smaller than this many meters, for a look from far away. They share all of their corners. */
export function thinned(box: HullBox, shapes: Shapes, least: number): Shapes {
  const far: Shapes = {}
  for (const [layer, shape] of Object.entries(shapes) as [HullLayer, BufferGeometry][]) {
    const corners = box.large(layer, least)
    if (corners.length === 0) continue
    const thin = new BufferGeometry()
    for (const [name, attribute] of Object.entries(shape.attributes)) thin.setAttribute(name, attribute)
    far[layer] = thin.setIndex(new BufferAttribute(corners, 1))
  }
  return far
}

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
