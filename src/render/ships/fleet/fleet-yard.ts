import { Color, type Material, type WebGLRenderer } from 'three'
import { flameOf } from '../../effects/plume.ts'
import { mixPaint } from '../../structures/building.ts'
import { lightOf, recolored, tinted, trailLightOf } from '../allegiance.ts'
import { dress, LAMP_POWER, type Shapes, shapesOf, solidsOf, thinned } from '../dressing.ts'
import type { Finishes } from '../finish/finishes.ts'
import { createGlow } from '../finish/materials.ts'
import { bakeOcclusion } from '../finish/occlusion.ts'
import type { Nozzle } from '../hulls/fittings.ts'
import { remember } from '../remember.ts'
import { fixedEngine, type ShipParts } from '../ship-parts.ts'
import { DESIGNS, type FleetKind } from './index.ts'

/** From this many meters on, parts smaller than that cannot be made out any more. */
const SIGHTS = [
  { from: 320, least: 2.5 },
  { from: 850, least: 7 },
] as const
/** Only engines of about the size of the largest one draw a trail. */
const TRAILING = 0.6

interface Body {
  near: Shapes
  far: { from: number; shapes: Shapes }[]
  nozzles: Nozzle[]
}

/** Builds the ships nobody can buy, each of them the first time it is needed. */
export class FleetYard {
  private readonly renderer: WebGLRenderer
  private readonly finishes: Finishes
  private readonly lamps = createGlow(new Color('#ffffff'), LAMP_POWER)
  private readonly bodies = new Map<FleetKind, Body>()
  private readonly paints = new Map<string, Record<'armor' | 'decks', Material>>()
  private readonly ships = new Map<string, ShipParts>()

  constructor(renderer: WebGLRenderer, finishes: Finishes) {
    this.renderer = renderer
    this.finishes = finishes
  }

  /** `owner` chooses among the coats of ships that have more than one. */
  build(kind: FleetKind, owner: number, isFoe: boolean): ShipParts {
    const { coats, beacons } = DESIGNS[kind]
    const number = owner % coats.length
    return remember(this.ships, `${kind} ${number} ${isFoe}`, () => {
      const { near, far, nozzles } = remember(this.bodies, kind, () => this.raise(kind))
      const paint = remember(this.paints, `${kind} ${number}`, () => mixPaint(this.finishes, coats[number]))
      const light = near.glow && tinted(near.glow.getAttribute('color'), isFoe)
      const finish = (shapes: Shapes) => dress(light && shapes.glow ? { ...shapes, glow: recolored(shapes.glow, light) } : shapes, paint, this.finishes, this.lamps)
      const largest = Math.max(...nozzles.map(({ radius }) => radius))
      return {
        parts: finish(near),
        far: far.map(({ from, shapes }) => ({ from, parts: finish(shapes) })),
        engines: nozzles.map(({ position, radius }) => fixedEngine(position, radius, flameOf(lightOf(isFoe)))),
        trails: nozzles
          .filter(({ radius }) => radius > largest * TRAILING)
          .map(({ position, radius }) => ({ position, style: { color: trailLightOf(isFoe), width: radius * 0.2, seconds: 2.4 }, steady: 0.5 })),
        beacons,
        coat: coats[number].colors.map((color) => new Color(color)),
      }
    })
  }

  private raise(kind: FleetKind): Body {
    const { ship, nozzles } = DESIGNS[kind].build()
    const near = shapesOf(ship)
    bakeOcclusion(this.renderer, solidsOf(near))
    return { near, far: SIGHTS.map(({ from, least }) => ({ from, shapes: thinned(ship, near, least) })), nozzles }
  }
}
