import type { HudFrame } from './frame.ts'
import { html, path, StyleValue, svg, TextValue } from './svg.ts'

/** The sign of the current quest. The same diamond stands in space, on the card and on the map. */
const QUEST_SIGN = 'M0 -10L7 0L0 10L-7 0Z'

export const questSign = (className: string): SVGSVGElement =>
  svg('svg', { viewBox: '-14 -14 28 28', class: className, 'aria-hidden': 'true' }, path('quest-sign__plate', QUEST_SIGN), path('quest-sign__shape', QUEST_SIGN))

/** Pixels a label may need beside the sign. */
export const LABEL_ROOM = 170
/** Pixels that the board with the prices takes from the right edge. */
const BOARD = 250

/** Whether the words of a mark have to go to its left side, because the right one is taken. */
export const isCrowded = (x: number, { offer }: Pick<HudFrame, 'offer'>): boolean => x > window.innerWidth - LABEL_ROOM - (offer ? BOARD : 0)
/** Marks closer than this many pixels belong to the same thing. */
const SAME_SPOT = 24
/** How far from the ship the sign circles, as a multiple of the ring. */
const ORBIT = 1.42
/** On a phone held sideways the ring sits so low that the sign would leave the screen, so it stays this many pixels above the edge. */
const FLOOR = 24
/** Degrees around straight down where the sign counts as below the ring. */
const BELOW = 50
const RADIANS = Math.PI / 180

/** Points to the goal: right on it, or from the rim of the pilot's ring when it is out of sight. */
export class GuideMarker {
  readonly element: HTMLElement
  private readonly place: StyleValue
  private readonly uprightness: StyleValue
  private readonly title: TextValue
  private readonly detail: TextValue

  constructor() {
    const title = html('b', 'guide__title')
    const detail = html('span', 'guide__detail')
    const label = html('div', 'guide__label', title, detail)
    this.element = html('div', 'guide', questSign('guide__sign'), html('div', 'guide__arm', label))
    this.place = new StyleValue(this.element, 'transform')
    this.uprightness = new StyleValue(this.element, '--back')
    this.title = new TextValue(title)
    this.detail = new TextValue(detail)
  }

  update(frame: HudFrame): void {
    const { guide, travel, deposit, foes, ship, reticle, seat } = frame
    // While mining, the gunsight already sits on the goal.
    const isBusy = travel !== null || (deposit !== null && guide?.jumpTo === null)
    this.element.classList.toggle('is-hidden', !guide || isBusy)
    if (!guide || isBusy) return
    this.element.classList.toggle('is-off', !guide.onScreen)
    this.element.classList.toggle('is-below', Math.abs(guide.angle - 90) < BELOW)
    this.element.classList.toggle('is-left', guide.onScreen ? isCrowded(guide.x, frame) : Math.abs(guide.angle) > 90)
    // A targeted enemy already carries its name and distance.
    const isTarget = foes.some((foe) => foe.targeted && Math.hypot(foe.x - guide.x, foe.y - guide.y) < SAME_SPOT)
    this.element.classList.toggle('is-bare', guide.onScreen && isTarget)
    this.title.set(guide.title)
    this.detail.set(guide.detail)
    if (guide.onScreen) {
      this.place.set(`translate3d(${guide.x.toFixed(1)}px,${guide.y.toFixed(1)}px,0)`)
      this.uprightness.set('0deg')
      return
    }
    // Sits on the rim of the ring and turns with the direction, only the words stay upright.
    const x = ship.x + (reticle.x - ship.x) * seat
    const y = ship.y + (reticle.y - ship.y) * seat
    const across = ORBIT * Math.cos(guide.angle * RADIANS)
    const down = ORBIT * Math.sin(guide.angle * RADIANS)
    const left = `calc(${x.toFixed(1)}px + var(--r) * ${across.toFixed(3)})`
    const top = `min(${y.toFixed(1)}px + var(--r) * ${down.toFixed(3)}, ${window.innerHeight - FLOOR}px)`
    this.place.set(`translate3d(${left},${top},0) rotate(${guide.angle.toFixed(1)}deg)`)
    this.uprightness.set(`${(-guide.angle).toFixed(1)}deg`)
  }
}
