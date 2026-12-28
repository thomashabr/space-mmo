import { Color, type Material, type WebGLRenderer } from 'three'
import type { Faction, FlagshipKind } from '../../../sim/types.ts'
import { FACTIONS } from '../../../sim/war.ts'
import type { Errands } from '../../errands.ts'
import type { Quality } from '../../quality.ts'
import { mixPaint } from '../../structures/building.ts'
import type { GiantShape } from '../../structures/index.ts'
import { recolored, tinted } from '../allegiance.ts'
import { dress, type Shapes, shapesOf, solidsOf } from '../dressing.ts'
import type { Finishes } from '../finish/finishes.ts'
import { createGlow } from '../finish/materials.ts'
import { bakeOcclusion, ShadeJob } from '../finish/occlusion.ts'
import { remember } from '../remember.ts'
import type { ShipPart, ShipParts } from '../ship-parts.ts'
import { buildArmament, NAVAL_KINDS, type NavalKind } from './armament.ts'
import { cutOut } from './carving.ts'
import { TITANS } from './index.ts'
import type { Body } from './raise.ts'
import { launch } from './slipway.ts'

/** Windows and furnaces of a flagship outshine those of any other ship. */
const LAMPS = 4.5

/** Shading something takes 72 looks from all sides. */
const VIEWS_PER_FRAME = 6

const FLAGSHIP_KINDS = Object.keys(TITANS) as FlagshipKind[]

/** Builds the flagships and whatever is bolted to them, shortly before they are needed. */
export class TitanYard {
  private readonly renderer: WebGLRenderer
  private readonly finishes: Finishes
  private readonly sights: Quality['titanSights']
  private readonly lamps = createGlow(new Color('#ffffff'), LAMPS)
  private readonly bodies = new Map<FlagshipKind, Body>()
  private readonly paints = new Map<FlagshipKind, Record<'armor' | 'decks', Material>>()
  private readonly flagships = new Map<string, GiantShape>()
  private readonly castings = new Map<string, Shapes>()
  private readonly armaments = new Map<string, ShipParts>()
  private readonly errands: Errands
  private isPreparing = false

  constructor(renderer: WebGLRenderer, finishes: Finishes, sights: Quality['titanSights'], errands: Errands) {
    this.renderer = renderer
    this.finishes = finishes
    this.sights = sights
    this.errands = errands
  }

  /** Gets everything ready that a battle needs. Call as soon as somebody is on the way to one. */
  prepare(): void {
    if (this.isPreparing) return
    this.isPreparing = true
    const cells = this.sights.map(({ cell }) => cell)
    for (const maker of FACTIONS) for (const kind of NAVAL_KINDS) this.shadeLater(shapesOf(buildArmament(kind, maker)), (shapes) => this.castings.set(`${kind} ${maker}`, shapes))
    for (const kind of FLAGSHIP_KINDS) void launch({ kind, cells }).then((body) => this.shadeLater(body.shapes, () => this.bodies.set(kind, body)))
  }

  /** `store` is called as soon as the shapes can be used. */
  private shadeLater(shapes: Shapes, store: (shapes: Shapes) => void): void {
    const job = new ShadeJob(this.renderer, solidsOf(shapes), VIEWS_PER_FRAME)
    this.errands.add(() => {
      job.work()
      if (job.isMeasured) void job.collectLater().then(() => store(shapes))
      return job.isMeasured
    })
  }

  /** Null until the hull is finished. */
  flagship(kind: FlagshipKind, isFoe: boolean): GiantShape | null {
    const body = this.bodies.get(kind)
    if (!body) {
      this.prepare()
      return null
    }
    return remember(this.flagships, `${kind} ${isFoe}`, () => {
      const { shapes, views, spheres, nozzles } = body
      const lit = lightUp(shapes, isFoe)
      const [near, ...far] = views.map((pieces) => pieces.map((piece, i) => this.finish(cutOut(lit, piece, spheres[i]), kind)))
      return {
        sections: spheres.map(({ center, radius }, i) => ({ parts: near[i], far: far.map((parts, k) => ({ from: this.sights[k + 1].from, parts: parts[i] })), middle: center, radius })),
        nozzles,
      }
    })
  }

  /** `maker` decides about the shape and `isFoe` about the light. */
  armament(kind: NavalKind, maker: Faction, isFoe: boolean): ShipParts {
    const flagship: FlagshipKind = maker === 'vela' ? 'meridian' : 'hunger'
    return remember(this.armaments, `${kind} ${maker} ${isFoe}`, () => {
      return {
        parts: this.finish(lightUp(this.cast(kind, maker), isFoe), flagship),
        engines: [],
        trails: [],
        coat: TITANS[flagship].coat.colors.map((color) => new Color(color)),
      }
    })
  }

  private finish(shapes: Shapes, kind: FlagshipKind): ShipPart[] {
    return dress(shapes, remember(this.paints, kind, () => mixPaint(this.finishes, TITANS[kind].coat)), this.finishes, this.lamps)
  }

  private cast(kind: NavalKind, maker: Faction): Shapes {
    return remember(this.castings, `${kind} ${maker}`, () => {
      const shapes = shapesOf(buildArmament(kind, maker))
      bakeOcclusion(this.renderer, solidsOf(shapes))
      return shapes
    })
  }
}

const lightUp = (shapes: Shapes, isFoe: boolean): Shapes =>
  shapes.glow ? { ...shapes, glow: recolored(shapes.glow, tinted(shapes.glow.getAttribute('color'), isFoe)) } : shapes
