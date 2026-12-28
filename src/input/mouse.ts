import { clamp } from '../sim/math.ts'
import type { Settings } from '../settings.ts'
import { type Device, type DeviceState, restingState, type Turn } from './device.ts'

const RADIANS_PER_PIXEL = 0.0021
/** Share of the screen at each edge where a visible cursor keeps turning the view, and how fast in radians per second. */
const EDGE = 0.16
const EDGE_SPEED = 2.4
/** A wheel reports pixels, lines or pages. This many pixels are one notch. */
const NOTCH = 100

/** Looks around, one to one and without any delay. */
export class Mouse implements Device {
  readonly aimAssist = 0.03
  readonly magnetism = 0
  private readonly canvas: HTMLCanvasElement
  private readonly settings: Settings
  private readonly buttons = new Set<number>()
  private readonly moved = { x: 0, y: 0 }
  /** Position of a visible cursor, from -1 to 1 across the screen. Null while nobody has moved it. */
  private cursor: { x: number; y: number } | null = null
  private lastMoved = -Infinity

  constructor(canvas: HTMLCanvasElement, settings: Settings, { onUnlock, onZoom }: { onUnlock: () => void; onZoom: (notches: number) => void }) {
    this.canvas = canvas
    this.settings = settings
    let wasLocked = false
    document.addEventListener('pointerlockchange', () => {
      // Escape always frees the mouse, which players expect to pause the game.
      if (wasLocked && !this.locked) onUnlock()
      wasLocked = this.locked
      this.rest()
    })
    window.addEventListener('pointermove', (event) => this.move(event))
    document.documentElement.addEventListener('pointerleave', () => (this.cursor = null))
    canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse') return
      this.buttons.add(event.button)
      // Browsers refuse to lock the mouse again right after Escape. The next shot asks once more.
      if (!this.locked) void this.capture()
    })
    window.addEventListener('pointerup', (event) => {
      if (event.pointerType === 'mouse') this.buttons.delete(event.button)
    })
    canvas.addEventListener('contextmenu', (event) => event.preventDefault())
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault()
        const pixels = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * 33
        onZoom(clamp(pixels / NOTCH, -2, 2))
      },
      { passive: false },
    )
    window.addEventListener('blur', () => this.release())
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas
  }

  get active(): boolean {
    return performance.now() - this.lastMoved < 1500 || this.buttons.size > 0
  }

  /** Must run inside a click, browsers refuse otherwise. Without it the visible cursor turns the view. */
  async capture(): Promise<void> {
    try {
      await this.canvas.requestPointerLock()
    } catch {
      // Embedded browsers may not allow it. Looking around with a visible cursor still works.
    }
  }

  releaseCursor(): void {
    if (this.locked) document.exitPointerLock()
  }

  release(): void {
    this.buttons.clear()
    this.rest()
  }

  private rest(): void {
    this.moved.x = this.moved.y = 0
    // It is still where the menu button was, which must not turn the view.
    this.cursor = null
  }

  private move(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return
    this.lastMoved = performance.now()
    this.moved.x += event.movementX
    this.moved.y += event.movementY
    if (!this.locked) this.cursor = { x: (event.clientX / window.innerWidth) * 2 - 1, y: (event.clientY / window.innerHeight) * 2 - 1 }
  }

  turn(dt: number): Turn {
    const scale = RADIANS_PER_PIXEL * this.settings.sensitivity
    const turn = { right: this.moved.x * scale, up: -this.moved.y * scale }
    this.moved.x = this.moved.y = 0
    if (this.cursor) {
      turn.right += pushAt(this.cursor.x) * EDGE_SPEED * dt
      turn.up -= pushAt(this.cursor.y) * EDGE_SPEED * dt
    }
    return turn
  }

  read(): DeviceState {
    return { ...restingState(), fire: this.buttons.has(0), missile: this.buttons.has(2) }
  }
}

/** A cursor that has run out of screen would leave the pilot unable to turn any further. */
const pushAt = (place: number): number => Math.sign(place) * clamp((Math.abs(place) - (1 - EDGE * 2)) / (EDGE * 2), 0, 1) ** 1.5
