import { idleInput } from '../sim/flight.ts'
import { clamp, normalize, sub, type Vec3 } from '../sim/math.ts'
import { specOf } from '../sim/ships.ts'
import { eyeOf, findShip, leadPoint } from '../sim/targeting.ts'
import type { PilotInput, ShipState, Sight, World } from '../sim/types.ts'
import type { Settings } from '../settings.ts'
import type { Device } from './device.ts'
import { GamepadDevice } from './gamepad.ts'
import { Keyboard } from './keyboard.ts'
import { Look } from './look.ts'
import { Mouse } from './mouse.ts'
import { TouchControls } from './touch.ts'

/** Outside of this angle the pull towards a target would feel like losing control. */
const MAGNET_ANGLE = 0.16
/** Share of the way to the target pulled per second, for a device with full magnetism right next to it. */
const MAGNET_STRENGTH = 3.4

export interface ControlActions {
  isFlying: () => boolean
  camera: () => void
  /** Moves the camera, positive numbers away from the ship. */
  zoom: (notches: number) => void
  jump: () => void
  /** Off into the open, and out of the rush again. */
  rush: () => void
  map: () => void
  /** Sells the cargo to whoever is around. */
  battle: () => void
  trade: () => void
  pause: () => void
}

/** Merges all devices into a look and the one thing the rules understand. */
export class Controls {
  readonly look = new Look()
  readonly mouse: Mouse
  readonly touch: TouchControls
  private readonly devices: Device[]
  private readonly settings: Settings
  private lastUsed: Device

  constructor(canvas: HTMLCanvasElement, settings: Settings, actions: ControlActions) {
    this.settings = settings
    this.mouse = new Mouse(canvas, settings, { onUnlock: actions.pause, onZoom: (notches) => actions.isFlying() && actions.zoom(notches) })
    this.touch = new TouchControls(actions, settings)
    this.devices = [
      this.mouse,
      this.touch,
      new Keyboard(actions.isFlying, { KeyV: actions.camera, KeyJ: actions.jump, KeyC: actions.rush, KeyM: actions.map, KeyB: actions.battle, KeyT: actions.trade, Escape: actions.pause, KeyP: actions.pause }),
      new GamepadDevice(actions),
    ]
    this.lastUsed = this.mouse
  }

  release(): void {
    for (const device of this.devices) device.release()
  }

  /**
   * Turns the look. Runs once for every picture, because a view that waits for the steps
   * of the rules would stutter. `course` leads it while the ship flies by itself.
   */
  updateLook(world: World, me: ShipState, course: Vec3 | null, dt: number): void {
    const flip = this.settings.invertY ? -1 : 1
    for (const device of this.devices) {
      const { right, up } = device.turn(dt)
      if (device.active) this.lastUsed = device
      this.look.turn(right, up * flip)
    }
    if (course) this.look.drift(course, dt)
    else this.pullTowardsTarget(world, me, dt)
  }

  read(sight: Sight): PilotInput {
    const input: PilotInput = { ...idleInput(), sight, aimAssist: this.lastUsed.aimAssist }
    for (const device of this.devices) {
      const state = device.read()
      input.strafe += state.strafe
      input.lift += state.lift
      input.throttle += state.throttle
      input.boost ||= state.boost
      input.fire ||= state.fire
      input.missile ||= state.missile
    }
    for (const axis of ['strafe', 'lift', 'throttle'] as const) input[axis] = clamp(input[axis], -1, 1)
    return input
  }

  private pullTowardsTarget(world: World, me: ShipState, dt: number): void {
    const target = findShip(world, me.targetId)
    const { magnetism } = this.lastUsed
    if (!target || magnetism === 0) return
    const { x, y, z } = normalize(sub(leadPoint(me, target, specOf(me).gun.speed), eyeOf(me)))
    const { yaw, pitch } = this.look
    const right = -Math.atan2(Math.sin(Math.atan2(-x, -z) - yaw), Math.cos(Math.atan2(-x, -z) - yaw))
    const up = Math.asin(clamp(y, -1, 1)) - pitch
    const away = Math.hypot(right, up)
    if (away > MAGNET_ANGLE) return
    const pull = 1 - Math.exp(-magnetism * MAGNET_STRENGTH * (1 - away / MAGNET_ANGLE) * dt)
    this.look.nudge(right * pull, up * pull)
  }
}
