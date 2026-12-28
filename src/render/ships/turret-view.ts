import { Group, MathUtils, Quaternion, Vector3 } from 'three'
import { createPartMesh } from './engine-view.ts'
import { BEARING } from './hulls/fittings.ts'
import type { TurretParts } from './ship-parts.ts'

/** How quickly the head follows. Guns answer the rules at once, so the picture must not be far behind. */
const RESPONSE = 13
/** Barrels may dip a little below the horizon of their turret and point almost straight up. */
const LOWEST = -0.2
const HIGHEST = 1.42
/** Share of the width of the turret by which a shot pushes the barrels back, and how quickly they return. */
const KICK = 0.22
const RETURN = 9

/** One gun turret on screen. The head turns, only the barrels go up and down. */
export class TurretView {
  readonly group = new Group()
  private readonly guns = new Group()
  private readonly standing: Quaternion
  private readonly head = new Group()
  private readonly aim = new Vector3()
  private yaw = 0
  private pitch = 0
  private recoil = 0

  constructor({ place, size, head, barrels }: TurretParts, shaded: boolean) {
    this.guns.add(...barrels.map((part) => createPartMesh(part, shaded)))
    this.head.add(...head.map((part) => createPartMesh(part, shaded)), this.guns)
    this.head.scale.setScalar(size)
    this.group.add(this.head)
    this.group.applyMatrix4(place)
    this.standing = this.group.quaternion.clone().invert()
  }

  /** `direction` is given in the axes of the ship. */
  point(direction: Vector3, dt: number): void {
    const { x, y, z } = this.aim.copy(direction).applyQuaternion(this.standing)
    // Straight above the dome there is no telling where to turn, so it stays where it is.
    const flat = Math.hypot(x, z)
    if (flat > 0.05) {
      const away = Math.atan2(-x, -z) - this.yaw
      this.yaw += Math.atan2(Math.sin(away), Math.cos(away)) * (1 - Math.exp(-RESPONSE * dt))
    }
    this.pitch = MathUtils.damp(this.pitch, MathUtils.clamp(Math.atan2(y, flat), LOWEST, HIGHEST), RESPONSE, dt)
    this.recoil *= Math.exp(-RETURN * dt)
    this.head.rotation.y = this.yaw
    this.guns.rotation.x = this.pitch
    // The barrels slide along their own axis.
    const back = this.recoil * KICK
    this.guns.position.set(0, BEARING - Math.sin(this.pitch) * back, Math.cos(this.pitch) * back)
  }

  kick(): void {
    this.recoil = 1
  }
}
