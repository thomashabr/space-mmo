import { type Material, MathUtils, type WebGLRenderer } from 'three'
import { solidCoat } from '../ships/finish/coat.ts'
import type { Finishes } from '../ships/finish/finishes.ts'
import { bakeOcclusion } from '../ships/finish/occlusion.ts'
import { dress, type Shapes, shapesOf, solidsOf } from '../ships/dressing.ts'
import type { HullBox, HullLayer } from '../ships/hulls/fittings.ts'
import { Assembly } from '../ships/kit/assembly.ts'
import { createDice } from '../ships/kit/dice.ts'
import type { Plated } from '../ships/kit/hull.ts'
import { beam, block } from '../ships/kit/parts.ts'
import { plating, type Plating } from '../ships/kit/plating.ts'
import type { LargeCoat } from './coats.ts'
import type { SectionShape } from './structure.ts'

// Buildings hundreds of meters long, made with the same tools as the ships.

export const createBuilding = (): HullBox => new Assembly<HullLayer>()

/** Adds a few parts to a building. A list of them can be worked off while the game goes on. */
export type Chore = (building: HullBox) => void

/** Longest side of a triangle on the walls of a building, in meters. The shade in its corners needs some of them. */
export const WALL = 9

/** Slabs of armor as large as houses. */
const SLABS = { lift: [0.8, 3.4], slant: 5, flat: WALL } as const
export const slabs = (building: HullBox, hull: Plated, along: readonly [number, number], sides: readonly number[], plan: Omit<Plating, 'side' | 'along'>): void =>
  sides.forEach((side, i) => plating(building, hull, { ...SLABS, ...plan, side, along, seed: plan.seed + i * 23 }))

/** Lines of light that wander over a side of a hull like circuits on a board. */
export function addVeins(building: HullBox, hull: Plated, { side, along, count, step, width, seed, color, lift = 3.6 }: {
  side: number
  along: readonly [number, number]
  count: number
  /** Length of one straight piece, in units of the hull and as a share of the side. */
  step: readonly [number, number]
  width: number
  seed: number
  color: string
  lift?: number
}): void {
  const dice = createDice(seed)
  const skin = hull.skin.raised(() => lift)
  for (let i = 0; i < count; i++) {
    let u = MathUtils.lerp(...along, dice())
    let across = 0.02
    let lengthwise = false
    const way = dice() < 0.5 ? -1 : 1
    let from = skin.at(...hull.spot(u, side, across))
    for (let k = 0; k < 9 && across < 0.94; k++) {
      if (lengthwise) u = MathUtils.clamp(u + way * step[0] * (0.4 + dice()), ...along)
      else across = Math.min(0.97, across + step[1] * (0.5 + dice()))
      lengthwise = !lengthwise
      const to = skin.at(...hull.spot(u, side, across))
      if (from.distanceTo(to) > width) building.add('glow', beam(from, to, width, width * 0.4), { color })
      from = to
    }
    building.add('glow', block(width * 3, width * 0.6, width * 3, width * 0.1).translate(...from.toArray()), { color })
  }
}

type Paint = Record<'armor' | 'decks', Material>

export function mixPaint(finishes: Finishes, { colors, finish }: LargeCoat): Paint {
  const coat = solidCoat(colors)
  return { armor: finishes.paint(coat, finish), decks: finishes.decks(coat, finish) }
}

/** The shapes of a building with all their shade. They can be painted more than once. */
export function raise(renderer: WebGLRenderer, building: HullBox): Shapes {
  const shapes = shapesOf(building)
  bakeOcclusion(renderer, solidsOf(shapes))
  return shapes
}

/** Something ready to be drawn. */
export function paintBuilding(shapes: Shapes, paint: Paint, finishes: Pick<Finishes, 'works' | 'metal' | 'glass'>, light: Material): SectionShape {
  const [largest] = solidsOf(shapes)
  largest.computeBoundingSphere()
  const { center, radius } = largest.boundingSphere!
  return { parts: dress(shapes, paint, finishes, light), middle: center.clone(), radius }
}
