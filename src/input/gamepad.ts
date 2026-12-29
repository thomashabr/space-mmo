import type { ControlActions } from './controls.ts'
import { type Device, type DeviceState, restingState, type Turn } from './device.ts'

const DEAD_ZONE = 0.14
/** Radians per second with the stick pushed all the way. */
const TURN_SPEED = 3
/** Standard mapping shared by Xbox and PlayStation pads. */
const BUTTON = { a: 0, b: 1, x: 2, y: 3, leftBumper: 4, rightBumper: 5, leftTrigger: 6, rightTrigger: 7, back: 8, start: 9, up: 12, down: 13, right: 15 }

function stick(value: number, curve: number): number {
  const size = Math.abs(value)
  if (size < DEAD_ZONE) return 0
  const past = (size - DEAD_ZONE) / (1 - DEAD_ZONE)
  return Math.sign(value) * past ** curve
}

/** The left stick flies, the right one looks around. */
export class GamepadDevice implements Device {
  readonly aimAssist = 0.065
  readonly magnetism = 0.7
  active = false
  private readonly actions: ControlActions
  private readonly wasDown = new Set<number>()

  constructor(actions: ControlActions) {
    this.actions = actions
  }

  private get pad(): Gamepad | null {
    return navigator.getGamepads?.().find((candidate) => candidate?.connected && candidate.mapping === 'standard') ?? null
  }

  release(): void {
    this.active = false
  }

  turn(dt: number): Turn {
    const { pad } = this
    this.active = false
    if (!pad) return { right: 0, up: 0 }
    const { camera, jump, rush, map, trade, pause } = this.actions
    for (const [button, action] of [[BUTTON.y, camera], [BUTTON.up, jump], [BUTTON.right, rush], [BUTTON.down, trade], [BUTTON.back, map], [BUTTON.start, pause]] as const) {
      this.pressOnce(button, pad.buttons[button]?.pressed ?? false, action)
    }
    const right = stick(pad.axes[2], 1.9)
    const up = -stick(pad.axes[3], 1.9)
    this.active = pad.buttons.some((button) => button.pressed) || Math.abs(right) + Math.abs(up) > 0
    return { right: right * TURN_SPEED * dt, up: up * TURN_SPEED * 0.7 * dt }
  }

  read(): DeviceState {
    const { pad } = this
    if (!pad) return restingState()
    const down = (index: number) => pad.buttons[index]?.pressed ?? false
    return {
      strafe: stick(pad.axes[0], 1.3),
      throttle: -stick(pad.axes[1], 1.3),
      lift: Number(down(BUTTON.rightBumper)) - Number(down(BUTTON.leftBumper)),
      boost: down(BUTTON.a),
      fire: down(BUTTON.rightTrigger),
      missile: down(BUTTON.leftTrigger) || down(BUTTON.b) || down(BUTTON.x),
    }
  }

  private pressOnce(index: number, down: boolean, action: () => void): void {
    if (down && !this.wasDown.has(index)) action()
    if (down) this.wasDown.add(index)
    else this.wasDown.delete(index)
  }
}
