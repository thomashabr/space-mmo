import { Color, Group, MathUtils, type PointLight, Vector3 } from 'three'
import { PLACES } from '../../sim/atlas.ts'
import { DASH, NOVA } from '../../sim/config.ts'
import { BEAK, HEART } from '../../sim/firebird.ts'
import type { RaidStage, RaidState, ShipState, World, WorldEvent } from '../../sim/types.ts'
import type { Blasts } from '../effects/blasts.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import { LIGHT } from '../palette.ts'
import { copyVec, placeBetween, toVector } from '../pose.ts'
import type { RebornFire } from '../ships/reborn/reborn-fire.ts'
import type { Shipyard } from '../ships/shipyard.ts'
import { drawAshes } from './ashes.ts'
import { drawCage } from './cage.ts'
import { EggView, TREASURE } from './egg.ts'
import { FireRings } from './fire-rings.ts'
import { FirebirdView } from './firebird-view.ts'
import { Nova } from './nova.ts'
import { Puffs } from './puffs.ts'
import { SheltersView } from './shelters-view.ts'

/** Candela and meters. His fire lights everything around, mostly himself. */
const FIRE_GLOW = 120_000
const FIRE_REACH = 1900
const REBORN_GLOW = 26_000
const FIRELIGHT = new Color('#ff9a58')
const WHITE_HOT = new Color('#ffe2b8')
/** The light hangs in front of his chest, or it would only graze his feathers. */
const LAMP = new Vector3(HEART.x, HEART.y + 50, HEART.z - 190)

const point = new Vector3()
const course = new Vector3()

/** Everything one sees of the raid apart from ships: the boss, the pieces of the gate and his attacks. */
export class RaidView {
  readonly group = new Group()
  private readonly bird: FirebirdView
  private readonly shelters: SheltersView
  private readonly rings: FireRings
  private readonly nova = new Nova()
  private readonly egg = new EggView()
  private readonly puffs: Puffs
  private readonly rebornFire: RebornFire
  private readonly stones: Color[]
  private readonly heart = new Vector3()
  /** How hot the reborn bird is. */
  private rebornHeat = 1
  /** Light of the great flash, fading. */
  private flash = 0
  private time = 0

  constructor({ structures, rebornFire, fireNoise, build }: Shipyard) {
    this.bird = new FirebirdView(structures.firebird, fireNoise)
    this.shelters = new SheltersView(structures)
    this.rings = new FireRings(fireNoise)
    this.puffs = new Puffs(fireNoise, 160)
    this.rebornFire = rebornFire
    this.stones = build({ kind: 'phoenix' }).coat
    this.group.add(this.bird.root, this.shelters.group, this.rings.group, this.nova.group, this.egg.group, this.puffs.mesh)
  }

  /** Runs before the camera moves, so that bodies stand where the ships expect them. */
  update(world: World, alpha: number, dt: number, sprites: SpriteBatch): void {
    const { raid } = world
    this.group.visible = raid !== null
    if (!raid) return
    this.time += dt
    this.flash = Math.max(0, this.flash - dt / 1.1)
    this.puffs.begin()
    this.bird.update(world, raid, alpha, dt)
    this.heart.copy(HEART).applyMatrix4(this.bird.root.matrixWorld)
    const { attack } = raid
    const nova = attack?.type === 'nova' ? attack.age : null
    const beckons = nova === null ? 0 : MathUtils.smoothstep(nova, 0, 0.8) * (nova < NOVA.chargeSeconds ? 1 : 0)
    this.shelters.update(raid, PLACES[world.place].lair?.position ?? raid.position, beckons, dt)
    this.nova.update(this.heart, raid.shelters, nova, dt, sprites)
    this.rings.update(raid.rings, alpha, dt)
    if (attack?.type === 'cage') drawCage(this.heart, attack, sprites)
    if (raid.stage === 'ashes') drawAshes(copyVec(point, raid.position), raid.age, sprites, this.puffs)
    this.drawReborn(world, raid, alpha, sprites)
    for (const { position, radius, age } of raid.flames) this.drawFlame(copyVec(point, position), radius, age)
    this.egg.update(raid.egg, alpha, dt, sprites)
    this.puffs.end(this.time)
  }

  private drawReborn(world: World, raid: RaidState, alpha: number, sprites: SpriteBatch): void {
    this.rebornHeat = 1
    for (const ship of world.ships) {
      if (!ship.alive || (ship.kind !== 'phoenix' && ship.kind !== 'ember')) continue
      if (ship.kind === 'phoenix') {
        this.drawPhoenix(ship, raid, alpha, sprites)
        continue
      }
      placeBetween(point, ship, alpha)
      sprites.glow(point, 24, LIGHT.foe, 0.5)
      this.puffs.add(point, 13, 1, ship.id)
    }
    this.rebornFire.update(this.time, this.rebornHeat)
  }

  private drawPhoenix(phoenix: ShipState, { attack }: RaidState, alpha: number, sprites: SpriteBatch): void {
    const dash = attack?.type === 'dash' && attack.stunnedAt === null && attack.age < DASH.aimSeconds + DASH.flySeconds ? attack : null
    const isStunned = attack?.type === 'dash' && attack.stunnedAt !== null
    const aiming = dash ? MathUtils.clamp(dash.age / DASH.aimSeconds, 0, 1) : 0
    this.rebornHeat = isStunned ? 0.35 : 1 + aiming * 0.6
    const middle = placeBetween(new Vector3(), phoenix, alpha)
    sprites.glow(middle, 50 + aiming * 50, LIGHT.foe, 0.16 * this.rebornHeat + aiming * 0.2)
    if (!dash || dash.age > DASH.aimSeconds) return
    // Shows the way he is about to take. Thin, because it often points right into the camera.
    const reach = DASH.speed * DASH.flySeconds
    copyVec(course, dash.course)
    point.copy(middle).addScaledVector(course, reach / 2 + 20)
    const isLocked = dash.age > DASH.aimSeconds - DASH.lockSeconds
    sprites.streak(point, course, reach, isLocked ? 3.4 : 1.6, isLocked ? WHITE_HOT : LIGHT.foe, isLocked ? 1.5 : 0.4 + aiming * 0.8)
  }

  private drawFlame(position: Vector3, radius: number, age: number): void {
    const seed = position.x * 0.13 + position.z * 0.07
    const grown = MathUtils.smoothstep(age, 0, 0.25)
    const heat = 1.15 * MathUtils.smoothstep(DASH.flameSeconds - age, 0, 1.3)
    this.puffs.add(position, radius * (0.9 + grown * 0.7), heat, seed)
    position.y += radius * 0.4 * Math.sin(seed * 7)
    this.puffs.add(position, radius * (0.6 + grown * 0.5), heat * 1.1, seed + 4)
  }

  /** His fire is the lamp of the whole place. */
  light({ raid, ships }: World, alpha: number, lamp: PointLight): void {
    if (!raid) return
    lamp.color.copy(FIRELIGHT)
    lamp.distance = FIRE_REACH
    lamp.position.copy(LAMP).applyMatrix4(this.bird.root.matrixWorld)
    lamp.intensity = FIRE_GLOW * (this.bird.heat + this.flash ** 2 * 9)
    const phoenix = raid.stage === 'phoenix' ? ships.find((ship) => ship.id === raid.phoenixId && ship.alive) : undefined
    if (phoenix) placeBetween(lamp.position, phoenix, alpha)
    // After he is gone, only sparks and the egg are left.
    if (raid.stage === 'ashes' || raid.stage === 'won') lamp.position.copy(copyVec(point, raid.egg?.position ?? raid.position))
    if (raid.stage === 'phoenix') lamp.intensity = REBORN_GLOW * this.rebornHeat
    if (raid.stage === 'ashes') lamp.intensity += REBORN_GLOW * MathUtils.smoothstep(raid.age, 1.5, 5.5) * 2
    if (raid.egg) lamp.intensity += REBORN_GLOW * 0.5
  }

  react(event: WorldEvent, { raid }: World, blasts: Blasts): void {
    if (!raid) return
    switch (event.type) {
      case 'raidStage':
        this.announce(event.stage, toVector(event.position), blasts)
        break
      case 'birdCracked':
        blasts.crack(toVector(event.position), toVector(raid.velocity), event.size * 0.34)
        break
      case 'ringFired':
        blasts.crack(this.bird.root.localToWorld(point.set(BEAK.x, BEAK.y, BEAK.z - 10)), toVector(raid.velocity), 5)
        break
      case 'ringPassed':
        blasts.shellBlast(toVector(event.position), 60, LIGHT.friend)
        break
      case 'novaBurst':
        this.flash = 1
        blasts.shockwave(toVector(event.position), NOVA.reach * 1.4, 2.2, FIRELIGHT)
        break
      case 'shelterMelted':
        blasts.crack(toVector(event.position), new Vector3(), 42)
        break
      case 'dashStarted':
        blasts.missileBlast(toVector(event.position))
        break
      case 'emberEaten':
        blasts.chip(toVector(event.position), LIGHT.foe)
        break
      case 'eggLaid':
        blasts.shockwave(toVector(event.position), 1100, 2.4, TREASURE)
        break
      case 'spoilsTaken':
        blasts.shellBlast(toVector(event.position), 90, TREASURE)
        blasts.chip(toVector(event.position), TREASURE)
        break
    }
  }

  private announce(stage: RaidStage, middle: Vector3, blasts: Blasts): void {
    if (stage === 'waking') blasts.shockwave(this.heart, 2600, 2.6, LIGHT.foe)
    if (stage === 'opening') {
      blasts.shockwave(this.heart, 1500, 1.7, FIRELIGHT)
      blasts.crack(this.heart, new Vector3(), 30)
    }
    if (stage === 'ashes') {
      this.flash = 0.8
      blasts.shipBlast(middle, new Vector3(), 90, LIGHT.foe, this.stones, 2.6)
      blasts.shockwave(middle, 4600, 3.2, LIGHT.foe)
    }
    if (stage === 'phoenix') {
      blasts.shockwave(middle, 2000, 2, LIGHT.foe)
      blasts.crack(middle, new Vector3(), 26)
    }
  }
}
