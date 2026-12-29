import { damp } from '../sim/math.ts'
import { type Device, type DeviceState, type Turn } from './device.ts'

/** Physical key positions, so WASD stays in place on a Czech keyboard too. */
const HANDLED = new Set([
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyV', 'KeyC', 'KeyJ', 'KeyB', 'KeyM', 'KeyT', 'Space', 'ShiftLeft', 'ShiftRight',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
])
/** Radians per second with an arrow held down. */
const TURN_SPEED = 2

export class Keyboard implements Device {
  readonly aimAssist = 0.05
  readonly magnetism = 0.5
  private readonly held = new Set<string>()
  private right = 0
  private up = 0
  /** Keeps flying until somebody touches the throttle. */
  private isCruising = false

  constructor(isFlying: () => boolean, actions: Partial<Record<string, () => void>>) {
    window.addEventListener('keydown', (event) => {
      if (!isFlying() || event.metaKey || event.ctrlKey || event.altKey) return
      if (HANDLED.has(event.code)) event.preventDefault()
      if (!event.repeat) this.press(event.code, actions)
      this.held.add(event.code)
    })
    window.addEventListener('keyup', (event) => this.held.delete(event.code))
    // A key released in another window would otherwise stay down forever.
    window.addEventListener('blur', () => this.release())
  }

  private press(code: string, actions: Partial<Record<string, () => void>>): void {
    actions[code]?.()
    if (code === 'KeyR') this.isCruising = !this.isCruising
    else if (code === 'KeyW' || code === 'KeyS') this.isCruising = false
  }

  /** Only arrows aim. Moving with WASD while aiming by mouse must not switch the aiming help. */
  get active(): boolean {
    return Math.abs(this.right) + Math.abs(this.up) > 0.05
  }

  release(): void {
    this.held.clear()
    this.isCruising = false
  }

  private axis(negative: string, positive: string): number {
    return Number(this.held.has(positive)) - Number(this.held.has(negative))
  }

  turn(dt: number): Turn {
    // Keys know only on and off. Easing them in makes small corrections possible.
    this.right = damp(this.right, this.axis('ArrowLeft', 'ArrowRight'), 9, dt)
    this.up = damp(this.up, this.axis('ArrowDown', 'ArrowUp'), 9, dt)
    if (!this.active) return { right: 0, up: 0 }
    return { right: this.right * TURN_SPEED * dt, up: this.up * TURN_SPEED * 0.75 * dt }
  }

  read(): DeviceState {
    return {
      strafe: this.axis('KeyA', 'KeyD'),
      lift: this.axis('KeyQ', 'KeyE'),
      throttle: this.isCruising ? 1 : this.axis('KeyS', 'KeyW'),
      boost: this.held.has('ShiftLeft') || this.held.has('ShiftRight'),
      fire: this.held.has('Space'),
      missile: this.held.has('KeyF'),
    }
  }
}
