import './touch.css'
import { TEXT } from '../content/strings.ts'
import type { HudFrame } from '../hud/frame.ts'
import { arc, Attribute, html, path, svg } from '../hud/svg.ts'
import type { Settings } from '../settings.ts'
import { clamp } from '../sim/math.ts'
import type { ControlActions } from './controls.ts'
import { type Device, type DeviceState, restingState, type Turn } from './device.ts'

/** Travel of the thumb for a full deflection, in pixels. */
const STICK_REACH = 56
/** Nobody holds a thumb perfectly straight. */
const DEAD_ZONE = 0.22
const RADIANS_PER_PIXEL = 0.0054
/** Radians per second by which the stick turns the view while the other thumb is not doing it. */
const STICK_TURN = 1.3

type HoldButton = 'fire' | 'missile' | 'boost'

const ICONS: Record<HoldButton | 'jump' | 'rush' | 'camera' | 'map' | 'pause', string> = {
  fire: `${arc(9, 145, 215)}${arc(9, -35, 35)}M0 -3V3M-3 0H3`,
  missile: 'M0 -10L4 -4V6L0 9L-4 6V-4ZM-4 3L-8 8M4 3L8 8',
  boost: 'M-7 1L0 -7L7 1M-7 8L0 0L7 8',
  jump: 'M0 -9L6 0L0 9L-6 0ZM-11 -5L-7.5 0L-11 5M11 -5L7.5 0L11 5',
  // An arrow that has left a trail.
  rush: 'M2 -8L10 0L2 8M10 0H-3M-10 -4H-5M-12 0H-7M-10 4H-5',
  // A planet on its way around the star. The orbit makes room for it.
  map: `${arc(1.2, 0, 360)}${arc(9.5, -10, 280)}M10.2 -6.7a3.4 3.4 0 1 1 -6.8 0a3.4 3.4 0 1 1 6.8 0`,
  camera: `${arc(4, 0, 360)}M-11 0C-6 -9 6 -9 11 0C6 9 -6 9 -11 0Z`,
  pause: 'M-4 -7V7M4 -7V7',
}

/** A long press on an iPhone would bring up the magnifying glass. */
function keepSystemAway(element: HTMLElement): void {
  element.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false })
}

/** Follows one finger from the moment it lands on an element until it leaves the glass. */
function trackFinger(element: HTMLElement, { onDown, onMove, onUp }: { onDown?: (event: PointerEvent) => void; onMove?: (event: PointerEvent) => void; onUp?: () => void }): void {
  let finger: number | null = null
  element.addEventListener('pointerdown', (event) => {
    if (finger !== null) return
    event.preventDefault()
    finger = event.pointerId
    element.setPointerCapture(finger)
    onDown?.(event)
  })
  element.addEventListener('pointermove', (event) => {
    if (event.pointerId === finger) onMove?.(event)
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    element.addEventListener(type, (event) => {
      if (event.pointerId !== finger) return
      finger = null
      onUp?.()
    })
  }
}

/** The way of a finger since it was last asked for. */
class Drag {
  private last: { x: number; y: number } | null = null
  private readonly way = { x: 0, y: 0 }

  get held(): boolean {
    return this.last !== null
  }

  start({ clientX, clientY }: PointerEvent): void {
    this.last = { x: clientX, y: clientY }
  }

  move({ clientX, clientY }: PointerEvent): void {
    if (!this.last) return
    this.way.x += clientX - this.last.x
    this.way.y += clientY - this.last.y
    this.last = { x: clientX, y: clientY }
  }

  end(): void {
    this.last = null
  }

  take(): { x: number; y: number } {
    const { x, y } = this.way
    this.way.x = this.way.y = 0
    return { x, y }
  }
}

/** Round buttons in the language of the HUD: the outline doubles as a gauge. */
class TouchButton {
  readonly element: HTMLButtonElement
  /** A thumb that holds a button down can look around with it. */
  readonly drag = new Drag()
  held = false
  private readonly gauge: Attribute

  constructor(name: keyof typeof ICONS) {
    const gauge = path('touch-button__gauge')
    this.element = html(
      'button',
      `touch-button touch-button--${name}`,
      svg(
        'svg',
        { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' },
        path('touch-button__plate', arc(46, 0, 360)),
        path('touch-button__track', arc(46, 0, 360)),
        gauge,
        svg('path', { class: 'touch-button__icon', d: ICONS[name], transform: 'scale(1.9)' }),
      ),
    )
    this.element.type = 'button'
    this.element.setAttribute('aria-label', TEXT.touch[name])
    this.gauge = new Attribute(gauge, 'd')
    trackFinger(this.element, {
      onDown: (event) => {
        this.hold(true)
        this.drag.start(event)
      },
      onMove: (event) => this.drag.move(event),
      onUp: () => this.hold(false),
    })
  }

  hold(held: boolean): void {
    this.held = held
    if (!held) this.drag.end()
    this.element.classList.toggle('is-held', held)
  }

  setGauge(fraction: number): void {
    this.gauge.set(fraction <= 0.01 ? '' : arc(46, -90, -90 + 360 * Math.min(1, fraction)))
  }
}

/** The left thumb flies from wherever it lands, the right one looks around and reaches all the buttons. */
export class TouchControls implements Device {
  readonly aimAssist = 0.085
  readonly magnetism = 1
  readonly element = html('div', 'touch')
  private readonly settings: Settings
  private readonly stickZone = html('div', 'touch__zone touch__zone--stick')
  private readonly lookZone = html('div', 'touch__zone touch__zone--look')
  private readonly knob = html('i', 'touch__knob')
  private readonly base = html('div', 'touch__stick', this.knob)
  private readonly buttons: Record<HoldButton, TouchButton> = {
    fire: new TouchButton('fire'),
    missile: new TouchButton('missile'),
    boost: new TouchButton('boost'),
  }
  private readonly jump = new TouchButton('jump')
  private readonly rush = new TouchButton('rush')
  private readonly look = new Drag()
  private isSteering = false
  private origin = { x: 0, y: 0 }
  private readonly deflection = { x: 0, y: 0 }

  constructor(actions: ControlActions, settings: Settings) {
    this.settings = settings
    const camera = new TouchButton('camera').element
    const map = new TouchButton('map').element
    const pause = new TouchButton('pause').element
    camera.addEventListener('click', actions.camera)
    map.addEventListener('click', actions.map)
    pause.addEventListener('click', actions.pause)
    this.jump.element.addEventListener('click', actions.jump)
    this.rush.element.addEventListener('click', actions.rush)
    const holds = Object.values(this.buttons).map((button) => button.element)
    for (const element of [this.stickZone, this.lookZone, ...holds]) keepSystemAway(element)
    this.element.append(this.stickZone, this.lookZone, this.base, ...holds, this.jump.element, this.rush.element, camera, map, pause)
    trackFinger(this.stickZone, { onDown: (event) => this.grab(event), onMove: (event) => this.steer(event), onUp: () => this.letGo() })
    trackFinger(this.lookZone, { onDown: (event) => this.look.start(event), onMove: (event) => this.look.move(event), onUp: () => this.look.end() })
  }

  get active(): boolean {
    return this.isSteering || this.isLooking || this.buttons.missile.held
  }

  private get isLooking(): boolean {
    return this.look.held || this.buttons.fire.held || this.buttons.boost.held
  }

  release(): void {
    this.letGo()
    this.look.end()
    for (const button of Object.values(this.buttons)) button.hold(false)
  }

  /** The buttons show what the HUD ring shows, right under the thumb. */
  update(frame: HudFrame): void {
    this.buttons.boost.setGauge(frame.energy)
    this.buttons.boost.element.classList.toggle('is-spent', frame.exhausted)
    this.buttons.missile.setGauge(frame.missiles > 0 ? 1 : frame.loading)
    this.buttons.missile.element.classList.toggle('is-ready', frame.missiles > 0 && frame.lock === 1)
    this.buttons.missile.element.classList.toggle('is-spent', frame.missiles === 0)
    const { travel, guide } = frame
    this.jump.element.classList.toggle('is-offered', guide?.jumpTo != null || travel?.phase === 'align')
    this.rush.element.classList.toggle('is-ready', frame.rush?.signal != null)
    this.rush.setGauge(frame.rush ? (frame.rush.phase === 'charge' ? frame.rush.charge : frame.rush.pace) : 0)
    this.jump.setGauge(travel?.phase === 'align' ? travel.progress : 0)
  }

  private grab(event: PointerEvent): void {
    this.isSteering = true
    this.origin = { x: event.clientX, y: event.clientY }
    this.base.classList.add('is-held')
    this.steer(event)
  }

  private steer(event: PointerEvent): void {
    let x = event.clientX - this.origin.x
    let y = event.clientY - this.origin.y
    const length = Math.hypot(x, y)
    if (length > STICK_REACH) {
      // The base follows a thumb that wandered off, so turning back responds at once.
      const over = 1 - STICK_REACH / length
      this.origin.x += x * over
      this.origin.y += y * over
      x -= x * over
      y -= y * over
    }
    this.deflection.x = x / STICK_REACH
    this.deflection.y = y / STICK_REACH
    this.base.style.transform = `translate3d(${this.origin.x}px,${this.origin.y}px,0)`
    this.knob.style.transform = `translate3d(${x}px,${y}px,0)`
  }

  private letGo(): void {
    this.isSteering = false
    this.deflection.x = this.deflection.y = 0
    this.base.classList.remove('is-held')
  }

  turn(dt: number): Turn {
    const ways = [this.look, this.buttons.fire.drag, this.buttons.boost.drag].map((drag) => drag.take())
    const scale = RADIANS_PER_PIXEL * this.settings.sensitivity
    const right = ways.reduce((sum, { x }) => sum + x, 0) * scale
    const up = ways.reduce((sum, { y }) => sum - y, 0) * scale
    // One thumb has to be enough to get around.
    return { right: this.isLooking ? right : right + pastDeadZone(this.deflection.x) * STICK_TURN * dt, up }
  }

  read(): DeviceState {
    return {
      ...restingState(),
      strafe: pastDeadZone(this.deflection.x),
      throttle: pastDeadZone(-this.deflection.y),
      boost: this.buttons.boost.held,
      fire: this.buttons.fire.held,
      missile: this.buttons.missile.held,
    }
  }
}

/** Reaches the full value a little before the edge, where the thumb gets lazy. */
const pastDeadZone = (value: number): number => Math.sign(value) * clamp((Math.abs(value) - DEAD_ZONE) / (0.88 - DEAD_ZONE), 0, 1)
