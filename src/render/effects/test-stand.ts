import { Vector3 } from 'three'
import { SHIPS } from '../../sim/config.ts'
import { GUNS, slotOf } from '../../sim/parts.ts'
import type { GunId, HullId, PartId } from '../../sim/types.ts'
import { LIGHT } from '../palette.ts'
import type { ShipView } from '../ships/ship-view.ts'
import type { Blasts } from './blasts.ts'
import { GUN_LOOKS, type GunLook } from './gun-looks.ts'
import { drawBolt } from './shots.ts'
import type { SpriteBatch } from './sprites.ts'

/** The camera needs a moment to get there, otherwise nobody would see the first shot. */
const DELAY = 0.45
const SALVO_SECONDS = 1.3
const REV_SECONDS = 1.5
const BOLT_SECONDS = 0.8

const AHEAD = new Vector3(0, 0, -1)
const STILL = new Vector3()

interface Bolt {
  position: Vector3
  course: Vector3
  speed: number
  age: number
  look: GunLook
}

interface Trial {
  ship: ShipView
  hull: HullId
  gun: GunId | null
  age: number
  nextShot: number
  /** Turrets take turns, like in battle. */
  hardpoint: number
}

/**
 * Lets a part show what it can do while the ship stands in the hangar. Nothing is
 * at stake there, so the rules are not involved.
 */
export class TestStand {
  /** Called with every shot, for its sound. */
  onShot: (gun: GunId) => void = () => {}
  private trial: Trial | null = null
  private bolts: Bolt[] = []

  try(ship: ShipView, hull: HullId, part: PartId): void {
    this.stop()
    const slot = slotOf(part)
    if (slot !== 'gun' && slot !== 'engine') return
    this.trial = { ship, hull, gun: slot === 'gun' ? (part as GunId) : null, age: 0, nextShot: DELAY, hardpoint: 0 }
    if (slot === 'engine') ship.showcase.effort = 1
  }

  stop(): void {
    if (this.trial) this.trial.ship.showcase.effort = 0
    this.trial = null
  }

  /** Sparks fly when a part is mounted for good. Paint needs no welding. */
  weld(ship: ShipView, hull: HullId, part: PartId, blasts: Blasts): void {
    const slot = slotOf(part)
    if (slot === 'coat') return
    const guns = slot === 'engine' ? [] : SHIPS[hull].hardpoints.map(({ position: { x, y, z } }) => new Vector3(x, y, z))
    const engines = slot === 'gun' ? [] : ship.joints
    for (const seam of [...guns, ...engines]) blasts.chip(seam.clone().applyMatrix4(ship.root.matrixWorld), LIGHT.friend)
  }

  update(dt: number, sprites: SpriteBatch, blasts: Blasts): void {
    const { trial } = this
    if (trial) {
      trial.age += dt
      if (trial.gun) this.fire(trial, trial.gun, blasts)
      if (trial.age > (trial.gun ? DELAY + SALVO_SECONDS : REV_SECONDS)) this.stop()
    }
    for (const bolt of this.bolts) {
      bolt.age += dt
      bolt.position.addScaledVector(bolt.course, bolt.speed * dt)
      drawBolt(sprites, bolt.position, bolt.course, bolt.look)
    }
    this.bolts = this.bolts.filter(({ age }) => age < BOLT_SECONDS)
  }

  private fire(trial: Trial, gun: GunId, blasts: Blasts): void {
    if (trial.age < trial.nextShot) return
    const { interval, bolts, speed, spread, reach } = GUNS[gun].gun
    const { hardpoints } = SHIPS[trial.hull]
    const { position: mount, size } = hardpoints[trial.hardpoint]
    trial.ship.kick(trial.hardpoint)
    trial.nextShot += interval
    trial.hardpoint = (trial.hardpoint + 1) % hardpoints.length
    const { matrixWorld } = trial.ship.root
    const look = GUN_LOOKS[gun]
    const position = new Vector3(mount.x, mount.y, mount.z).addScaledVector(AHEAD, size * reach).applyMatrix4(matrixWorld)
    for (let i = 0; i < bolts; i++) {
      const course = new Vector3().randomDirection().multiplyScalar(spread).add(AHEAD).transformDirection(matrixWorld)
      this.bolts.push({ position: position.clone(), course, speed, age: 0, look })
    }
    blasts.muzzle(position, STILL, look)
    this.onShot(gun)
  }
}
