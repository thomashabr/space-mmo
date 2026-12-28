import { Color, type DataTexture, type Material, type Texture, Vector3, type WebGLRenderer } from 'three'
import { FACTORY_FIT, isHull } from '../../sim/parts.ts'
import type { Faction, FlagshipKind, GiantKind, HullId, ShipKind, ShipState } from '../../sim/types.ts'
import { createFireNoise } from '../effects/fire-noise.ts'
import { Errands } from '../errands.ts'
import { LIGHT } from '../palette.ts'
import type { Quality } from '../quality.ts'
import { DARK_STONE, STONE } from '../structures/ancients.ts'
import { PIRATE_COAT } from '../structures/coats.ts'
import { mixPaint } from '../structures/building.ts'
import { createStructures, type GiantShape, type Structures } from '../structures/index.ts'
import type { Section } from '../structures/structure.ts'
import { createFinishes, type Finishes } from './finish/finishes.ts'
import { createGlow } from './finish/materials.ts'
import { bakeOcclusion } from './finish/occlusion.ts'
import { FleetYard } from './fleet/fleet-yard.ts'
import { DESIGNS, type FleetKind } from './fleet/index.ts'
import { HullDock } from './hulls/dock.ts'
import { createMountedGeometry, type FixtureKind } from './mounted/index.ts'
import { PaintShop } from './paint-shop.ts'
import { buildEmber } from './reborn/ember.ts'
import { buildReborn, buildRebornWing, buildTailFlames, buildWingFlames, SHOULDER, TAIL_TIPS, toLeft, WING_TIP } from './reborn/phoenix.ts'
import { RebornFire } from './reborn/reborn-fire.ts'
import { overlay, type ShipPart, type ShipParts, solid } from './ship-parts.ts'
import type { NavalKind } from './titans/armament.ts'
import { TITANS } from './titans/index.ts'
import { TitanYard } from './titans/titan-yard.ts'

export interface ShipOrder {
  kind: ShipKind
  fit?: ShipState['fit']
  /** Traders all have colors of their own. */
  owner?: number
  /** Each side of the war bolts guns of its own to its flagship. */
  maker?: Faction | null
  /** Enemies burn a different kind of light. */
  isFoe?: boolean
}

export interface Shipyard {
  /** What a ship is made of. Ships that look the same share everything. */
  build(order: ShipOrder): ShipParts
  /** Null as long as a flagship is not finished. */
  giant(kind: GiantKind, isFoe: boolean): GiantShape | null
  /** Call as soon as somebody is on the way to a battle, and `work` once per frame. */
  prepareBattle(): void
  work(): void
  structures: Structures
  finishes: Finishes
  /** Every flame in the game is cut out of this picture. */
  fireNoise: DataTexture
  rebornFire: RebornFire
}

const STONES = [STONE, DARK_STONE].map((color) => new Color(color))

/** Whatever does not come out of another yard and is not for sale. */
type RareKind = Exclude<ShipKind, HullId | FleetKind | NavalKind>

const isFleet = (kind: ShipKind): kind is FleetKind => kind in DESIGNS
const isNaval = (kind: ShipKind): kind is NavalKind => kind === 'battery' || kind === 'projector' || kind === 'reactor'
const isFlagship = (kind: GiantKind): kind is FlagshipKind => kind in TITANS

/** Builds every hull once. Player ships are put together as their pilots wish. */
export async function createShipyard(renderer: WebGLRenderer, quality: Quality, sky: Texture): Promise<Shipyard> {
  const finishes = createFinishes(renderer, quality, sky)
  const dock = new HullDock(renderer, finishes, await PaintShop.open(finishes, quality.coatSize))
  const coat = finishes.paint()
  const { armor } = mixPaint(finishes, PIRATE_COAT)
  const heat = createGlow(LIGHT.foe, 1.6)
  // Machines of the gate builders bring the colors of their fire along.
  const blaze = createGlow(new Color('#ffffff'), 1.5)
  const fireNoise = createFireNoise()
  const rebornFire = new RebornFire(fireNoise)
  const fleet = new FleetYard(renderer, finishes)
  const errands = new Errands()
  const titans = new TitanYard(renderer, finishes, quality.titanSights, errands)
  const structures = createStructures(renderer, finishes)
  const rare: Record<RareKind, ShipParts> = {
    turret: buildMounted(renderer, 'turret', finishes, armor, heat),
    generator: buildMounted(renderer, 'generator', finishes, armor, heat),
    heart: buildMounted(renderer, 'heart', finishes, armor, createGlow(LIGHT.foe, 2.4)),
    feather: buildMounted(renderer, 'feather', finishes, coat, blaze),
    furnace: buildMounted(renderer, 'furnace', finishes, coat, blaze),
    phoenix: buildPhoenix(renderer, finishes, coat, rebornFire),
    ember: { parts: finishRelic(renderer, buildEmber(), finishes, coat, rebornFire.core.material), engines: [], trails: [trailOf(new Vector3(), 2, 1.1)], coat: STONES },
  }
  return {
    finishes,
    fireNoise,
    rebornFire,
    structures,
    build({ kind, fit, owner = 0, maker, isFoe = false }) {
      if (isHull(kind)) return dock.assemble(fit ?? { ...FACTORY_FIT, hull: kind })
      if (isNaval(kind)) return titans.armament(kind, maker ?? 'vela', isFoe)
      return isFleet(kind) ? fleet.build(kind, owner, isFoe) : rare[kind]
    },
    prepareBattle: () => titans.prepare(),
    work: () => errands.work(),
    giant: (kind, isFoe) => (isFlagship(kind) ? titans.flagship(kind, isFoe) : structures.giants[kind]),
  }
}

/** Fire that never goes out, no matter how slowly its owner flies. */
const trailOf = (position: Vector3, width: number, seconds: number, wing?: number): ShipParts['trails'][number] => ({
  position,
  wing,
  style: { color: LIGHT.foeTrail, width, seconds },
  steady: 0.9,
})

function buildPhoenix(renderer: WebGLRenderer, finishes: Finishes, coat: Material, { core, flames }: RebornFire): ShipParts {
  const wing = buildRebornWing()
  return {
    parts: [...finishRelic(renderer, buildReborn(), finishes, coat, core.material), overlay(buildTailFlames(), flames, 7)],
    engines: [],
    wings: [
      { joint: SHOULDER, side: 1, parts: [...finishRelic(renderer, wing, finishes, coat, core.material), overlay(buildWingFlames(1), flames, 7)] },
      { joint: toLeft(SHOULDER), side: -1, parts: [...finishRelic(renderer, wing.mirror(), finishes, coat, core.material), overlay(buildWingFlames(-1), flames, 7)] },
    ],
    trails: [
      trailOf(TAIL_TIPS[0], 3.2, 1.35),
      ...[TAIL_TIPS[2], toLeft(TAIL_TIPS[2])].map((tip) => trailOf(tip, 1.5, 1.1)),
      ...[WING_TIP, toLeft(WING_TIP)].map((tip, i) => trailOf(tip, 1.4, 0.9, i)),
    ],
    coat: STONES,
  }
}

/** Something the gate builders left behind, small enough to fly. */
function finishRelic(renderer: WebGLRenderer, relic: Section, { metal }: Finishes, coat: Material, blaze: Material): ShipPart[] {
  const [paint, frame, glow] = [relic.take('paint'), relic.take('metal'), relic.take('glow')]
  bakeOcclusion(renderer, [paint, frame])
  return [solid(paint, coat), solid(frame, metal), overlay(glow, blaze)]
}

function buildMounted(renderer: WebGLRenderer, kind: FixtureKind, { metal }: Finishes, coat: Material, heat: Material): ShipParts {
  const shape = createMountedGeometry(kind)
  bakeOcclusion(renderer, [shape.paint, shape.metal])
  return {
    parts: [solid(shape.paint, coat), solid(shape.metal, metal), overlay(shape.glow, heat)],
    engines: [],
    trails: [],
    coat: PIRATE_COAT.colors.map((color) => new Color(color)),
  }
}
