import { Color, Vector3, type WebGLRenderer } from 'three'
import { SHIPS } from '../../../sim/config.ts'
import { GUNS } from '../../../sim/parts.ts'
import type { EngineId, Fit, GunId, HullId } from '../../../sim/types.ts'
import { ENGINE_MODELS } from '../engines/index.ts'
import type { Finishes } from '../finish/finishes.ts'
import { createGlow } from '../finish/materials.ts'
import { bakeOcclusion } from '../finish/occlusion.ts'
import { GUN_MODELS } from '../guns/index.ts'
import { dress, LAMP_POWER, type Shapes, shapesOf, solidsOf } from '../dressing.ts'
import type { Paint, PaintShop } from '../paint-shop.ts'
import { remember } from '../remember.ts'
import { fixedEngine, type ShipPart, type ShipParts, type TurretParts } from '../ship-parts.ts'
import { buildTurretHead, createModel, type HullBox, type HullModel, turretPlaces } from './fittings.ts'
import { buildIronclad } from './ironclad.ts'
import { buildKraken } from './kraken.ts'
import { buildObelisk } from './obelisk.ts'
import { buildSaturn } from './saturn.ts'

const BUILDERS: Record<HullId, () => HullModel> = { ironclad: buildIronclad, saturn: buildSaturn, obelisk: buildObelisk, kraken: buildKraken }

interface Body extends Omit<HullModel, 'ship'> {
  shapes: Shapes
}

/**
 * Puts the ships of pilots together from a hull and the parts they have chosen. Everything
 * is modelled once, the first time somebody wants to see it, and shared by all ships.
 */
export class HullDock {
  private readonly renderer: WebGLRenderer
  private readonly finishes: Finishes
  private readonly paintShop: PaintShop
  private readonly lamps = createGlow(new Color('#ffffff'), LAMP_POWER)
  private readonly head: Shapes
  private readonly bodies = new Map<HullId, Body>()
  private readonly guns = new Map<GunId, Shapes>()
  private readonly engines = new Map<EngineId, Shapes>()
  private readonly ships = new Map<string, ShipParts>()

  constructor(renderer: WebGLRenderer, finishes: Finishes, paintShop: PaintShop) {
    this.renderer = renderer
    this.finishes = finishes
    this.paintShop = paintShop
    const head = createBox()
    buildTurretHead(head)
    this.head = this.shade(head)
  }

  assemble({ hull, gun, engine, coat }: Fit): ShipParts {
    const key = `${hull} ${gun} ${engine} ${coat}`
    let ship = this.ships.get(key)
    if (!ship) {
      const paint = this.paintShop.mix(coat, hull)
      const { shapes, seats, nozzles } = this.body(hull)
      const { joint, girth, swing, mouths, flame } = ENGINE_MODELS[engine]
      const end = this.dress(this.engine(engine), paint)
      ship = {
        parts: this.dress(shapes, paint),
        engines: [
          ...seats.map(({ position, radius }) => ({
            joint: position,
            scale: radius / girth,
            swing,
            parts: end,
            mouths: mouths.map(({ x, y, z, radius: width }) => ({ position: new Vector3(x, y, z - joint), radius: width })),
            flame,
          })),
          ...nozzles.map(({ position, radius }) => fixedEngine(position, radius, flame)),
        ],
        turrets: this.turretsOf(hull, gun, paint),
        trails: seats.map(({ position, radius }) => ({ position, style: { color: flame.color, width: radius * 0.13, seconds: 2.4 }, steady: 0.34 })),
        coat: paint.colors,
      }
      this.ships.set(key, ship)
    }
    return ship
  }

  private turretsOf(hull: HullId, gun: GunId, paint: Paint): TurretParts[] {
    const head = this.dress(this.head, paint)
    const barrels = this.dress(this.gun(gun), paint)
    return turretPlaces(SHIPS[hull].hardpoints).map(({ place, size }) => ({ place, size, head, barrels }))
  }

  private dress(shapes: Shapes, paint: Paint): ShipPart[] {
    return dress(shapes, paint, this.finishes, this.lamps)
  }

  private shade(box: HullBox): Shapes {
    const shapes = shapesOf(box)
    bakeOcclusion(this.renderer, solidsOf(shapes))
    return shapes
  }

  private body(id: HullId): Body {
    return remember(this.bodies, id, () => {
      const { ship, ...rest } = BUILDERS[id]()
      return { shapes: this.shade(ship), ...rest }
    })
  }

  /** The guns of one turret that is one meter wide, built around their bearing. */
  private gun(id: GunId): Shapes {
    return remember(this.guns, id, () => {
      const { build, length, apart } = GUN_MODELS[id]
      const scale = GUNS[id].gun.reach / length
      const guns = createBox()
      for (const side of apart > 0 ? [-1, 1] : [0]) {
        const gun = createBox()
        build(gun, -length)
        guns.join(gun.scale(scale).move(side * apart, 0))
      }
      return this.shade(guns)
    })
  }

  /** The end of an engine in the size it was drawn at, built around its joint. */
  private engine(id: EngineId): Shapes {
    return remember(this.engines, id, () => {
      const { build, joint } = ENGINE_MODELS[id]
      const engine = createBox()
      build(engine)
      return this.shade(engine.move(0, 0, -joint))
    })
  }
}

const createBox = (): HullBox => createModel().ship

