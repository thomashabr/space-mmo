import { clamp, damp, type Vec3, vec3 } from '../sim/math.ts'

/** Close to straight up and down the view would start to spin around itself. */
const MAX_PITCH = 1.4
/** Seconds without a movement of the hand after which the view may be led by somebody else. */
const PATIENCE = 0.6
/** How quickly it is led. */
const GLIDE = 2.6

/** The same direction as the angle closest to `reference`, so that nothing turns the long way round. */
const closestTo = (reference: number, angle: number): number => reference + Math.atan2(Math.sin(angle - reference), Math.cos(angle - reference))

/**
 * Where the pilot is looking. The hand turns it one to one and nothing ever pulls
 * it away while the hand moves. The guns aim at its middle, the ship follows.
 */
export class Look {
  /** Radians to the left as seen from above. */
  yaw = 0
  /** Radians up. */
  pitch = 0
  private rested = 0

  get direction(): Vec3 {
    const level = Math.cos(this.pitch)
    return vec3(-Math.sin(this.yaw) * level, Math.sin(this.pitch), -Math.cos(this.yaw) * level)
  }

  turn(right: number, up: number): void {
    if (right === 0 && up === 0) return
    this.nudge(right, up)
    this.rested = 0
  }

  /** Help from the game. It does not count as a movement of the hand. */
  nudge(right: number, up: number): void {
    this.yaw -= right
    this.pitch = clamp(this.pitch + up, -MAX_PITCH, MAX_PITCH)
  }

  face({ x, y, z }: Vec3): void {
    this.yaw = Math.atan2(-x, -z)
    this.pitch = clamp(Math.asin(clamp(y, -1, 1)), -MAX_PITCH, MAX_PITCH)
  }

  /** Glides towards a direction once the hand has come to rest. */
  drift({ x, y, z }: Vec3, dt: number): void {
    this.rested += dt
    if (this.rested < PATIENCE) return
    this.yaw = damp(this.yaw, closestTo(this.yaw, Math.atan2(-x, -z)), GLIDE, dt)
    this.pitch = damp(this.pitch, clamp(Math.asin(clamp(y, -1, 1)), -MAX_PITCH, MAX_PITCH), GLIDE, dt)
  }
}
