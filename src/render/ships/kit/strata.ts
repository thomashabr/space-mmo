import { type BufferGeometry, MathUtils, Matrix4 } from 'three'
import type { Fitting } from './assembly.ts'
import { createDice, type Dice } from './dice.ts'
import type { Plated } from './hull.ts'
import { block } from './parts.ts'
import { cutPlate } from './plate.ts'
import { fixtureAt, type PlateBox, SWATCH, type Swatch } from './plating.ts'
import type { Spot } from './skin.ts'

// The largest ships were never finished. Every generation laid another layer of armor over
// the last one, always along the course, until the hull looked like a cliff.

export interface Strata {
  side: number
  /** Covered part, along the hull in its own units. */
  along: readonly [number, number]
  /** Rows of slabs next to each other, and layers on top of each other. */
  rows: number
  layers: number
  /** Shortest and longest slab. */
  length: readonly [number, number]
  /** Height of the lowest layer, and what each further one adds. */
  lift: readonly [number, number]
  /** Share of the lowest layer that is covered. Gaps show the machinery below. */
  cover?: number
  seed: number
  swatch: (place: { u: number; across: number; layer: number; dice: Dice }) => Swatch
  mirrored?: boolean
}

export function strata(ship: PlateBox, hull: Plated, plan: Strata): void {
  const { side, along, rows, layers, length, lift, cover = 0.94, seed, swatch, mirrored } = plan
  const dice = createDice(seed)
  const { alongU, alongV } = hull.skin.frame(...hull.spot(MathUtils.lerp(...along, 0.5), side, 0.5))
  const unit = alongU.length()
  const total = Math.abs(along[1] - along[0]) * unit
  const row = alongV.length() / rows
  const spotAt = (x: number, y: number): Spot => hull.spot(MathUtils.lerp(...along, MathUtils.clamp(x / total, 0, 1)), side, MathUtils.clamp(y / (row * rows), 0, 1))
  for (let layer = 0; layer < layers; layer++) {
    for (let r = 0; r < rows; r++) {
      let x = -dice() * length[0]
      while (x < total) {
        const long = MathUtils.lerp(...length, dice() ** 1.7)
        const [from, to] = [Math.max(0, x), Math.min(total, x + long)]
        x += long * (layer === 0 ? 1 : 0.8 + dice() * 1.5)
        if (to - from < row * 0.6 || dice() > cover * 0.62 ** layer) continue
        const low = (r + (layer === 0 ? 0 : (dice() - 0.4) * 0.8)) * row
        const high = low + row * (layer === 0 ? 1 : 0.4 + dice() * 0.9)
        const height = lift[0] + lift[1] * (layer + dice() * 0.8)
        const tone = swatch({ u: MathUtils.lerp(...along, (from + to) / 2 / total), across: low / (row * rows), layer, dice })
        const slab = outlineOf([from, to], [Math.max(0, low), Math.min(row * rows, high)], dice)
        ship.add('paint', cutPlate(hull.skin, slab.map(([a, b]) => spotAt(a, b)), { lift: height, depth: height * 0.8 + 0.3, gap: row * 0.02, bevel: Math.min(0.3, row * 0.05), worn: row * 0.12, step: Math.max(9, length[0]) }), { swatch: SWATCH[tone], mirrored })
      }
    }
  }
}

/** A long slab whose ends are broken off at an angle. */
function outlineOf([x0, x1]: [number, number], [y0, y1]: [number, number], dice: Dice): [number, number][] {
  const reach = Math.min((x1 - x0) * 0.3, (y1 - y0) * (0.4 + dice() * 1.4))
  const front = dice()
  const back = dice()
  return [
    [x0 + (front < 0.5 ? reach : 0), y0],
    [x1 - (back < 0.5 ? reach : 0), y0],
    [x1, y0 + (y1 - y0) * (back < 0.5 ? 0.5 : 0.35)],
    [x1 - (back < 0.5 ? 0 : reach), y1],
    [x0 + (front < 0.5 ? 0 : reach), y1],
    [x0, y0 + (y1 - y0) * (front < 0.5 ? 0.5 : 0.65)],
  ]
}

/** Splinters along an edge of the hull. They break up its outline and give it scale. */
export function splinters(ship: PlateBox, hull: Plated, { side, across, along, count, size, seed, fitting = {} }: {
  side: number
  across: number
  along: readonly [number, number]
  count: number
  /** Thickness and length of the largest ones. */
  size: readonly [number, number]
  seed: number
  fitting?: Fitting
}): void {
  const dice = createDice(seed)
  const parts: BufferGeometry[] = []
  for (let i = 0; i < count; i++) {
    const spot = hull.spot(MathUtils.lerp(...along, dice()), side, MathUtils.clamp(across + (dice() - 0.5) * 0.24, 0, 1))
    const share = 0.25 + dice() ** 2 * 0.75
    const [thick, long] = [size[0] * share, size[1] * (0.2 + dice() ** 1.5 * 0.8)]
    const place = fixtureAt(hull.skin, spot, thick * (0.2 + dice() * 1.3)).multiply(new Matrix4().makeRotationY((dice() - 0.5) * 0.06))
    parts.push(block(thick * (0.5 + dice()), thick, long, thick * 0.12, 0.7 + dice() * 0.3).applyMatrix4(place))
  }
  ship.add('paint', parts, fitting)
}
