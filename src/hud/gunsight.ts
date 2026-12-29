import { FLOTSAM_TEXTS } from '../content/flotsam.ts'
import { ORE_COLORS } from '../content/looks.ts'
import { ITEM_NAMES } from '../content/story.ts'
import type { FlotsamKind } from '../sim/types.ts'
import type { HudFrame, ScreenPoint } from './frame.ts'
import { arc, Attribute, html, path, StyleValue, svg, TextValue, ticks } from './svg.ts'

const HIT_SECONDS = 0.16
/** Four arcs, open where the lines of a cross would be. */
const CIRCLE = [20, 110, 200, 290].map((from) => arc(18, from, from + 50)).join('')

/** A hairline between two points, moved by the graphics card instead of being redrawn. */
class Hairline {
  readonly element: HTMLElement
  private readonly transform: StyleValue
  private readonly opacity: StyleValue

  constructor(className: string) {
    this.element = html('i', `hairline ${className}`)
    this.transform = new StyleValue(this.element, 'transform')
    this.opacity = new StyleValue(this.element, 'opacity')
  }

  /** `gap` leaves room for the marks at both ends. */
  draw(from: ScreenPoint, to: ScreenPoint | null, gap: number): void {
    const dx = to ? to.x - from.x : 0
    const dy = to ? to.y - from.y : 0
    const length = Math.hypot(dx, dy) - gap * 2
    if (length <= 0) {
      this.opacity.set('0')
      return
    }
    const angle = Math.atan2(dy, dx)
    const x = from.x + Math.cos(angle) * gap
    const y = from.y + Math.sin(angle) * gap
    this.opacity.set('1')
    this.transform.set(`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${angle.toFixed(3)}rad) scaleX(${length.toFixed(1)})`)
  }
}

const moveTo = ({ x, y }: ScreenPoint): string => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`

/** Where the guns shoot and where to point them. */
export class Gunsight {
  readonly elements: HTMLElement[]
  private readonly sight: HTMLElement
  private readonly lead = html('i', 'lead')
  private readonly leadLine = new Hairline('hairline--lead')
  private readonly sightPlace: StyleValue
  private readonly leadPlace: StyleValue
  private readonly oreColor: StyleValue
  private readonly drilled: Attribute
  private readonly ore: TextValue
  private readonly name: TextValue
  private readonly detail: TextValue
  private hitAge = HIT_SECONDS

  constructor() {
    const drilled = path('sight__drilled')
    const ore = html('span', 'sight__ore')
    const name = html('b', 'sight__name')
    const detail = html('span', 'sight__detail')
    this.sight = html(
      'div',
      'sight',
      svg(
        'svg',
        { viewBox: '-40 -40 80 80', class: 'sight__drawing', 'aria-hidden': 'true' },
        path('sight__plate', CIRCLE),
        path('sight__arcs', CIRCLE),
        path('sight__claws', arc(26, 55, 125) + arc(26, -125, -55)),
        drilled,
        path('sight__hit', ticks(22, 30, [45, 135, 225, 315])),
        svg('circle', { class: 'sight__dot', r: 1.8 }),
      ),
      ore,
      html('p', 'sight__find', name, detail),
    )
    this.elements = [this.leadLine.element, this.lead, this.sight]
    this.sightPlace = new StyleValue(this.sight, 'transform')
    this.leadPlace = new StyleValue(this.lead, 'transform')
    this.oreColor = new StyleValue(this.sight, '--ore')
    this.drilled = new Attribute(drilled, 'd')
    this.ore = new TextValue(ore)
    this.name = new TextValue(name)
    this.detail = new TextValue(detail)
  }

  /** Confirms a hit right where the pilot is looking. */
  showHit(kill: boolean): void {
    this.hitAge = kill ? -0.25 : 0
    this.sight.classList.toggle('is-kill', kill)
  }

  update(frame: HudFrame, dt: number): void {
    this.hitAge += dt
    this.sightPlace.set(moveTo(frame.reticle))
    this.sight.classList.toggle('is-on-target', frame.onTarget)
    this.sight.classList.toggle('is-hitting', this.hitAge < HIT_SECONDS)
    this.showDeposit(frame)

    const target = frame.foes.find((foe) => foe.targeted && foe.onScreen)
    this.showFind(target || frame.deposit ? null : frame.spotted)
    const lead = target && !frame.onTarget ? frame.lead : null
    this.lead.classList.toggle('is-hidden', !lead)
    if (lead) this.leadPlace.set(moveTo(lead))
    this.leadLine.draw(target ?? frame.reticle, lead, 9)
  }

  /** Whatever floats around has a name. Nobody has time to read it in a fight. */
  private showFind(thing: FlotsamKind | null): void {
    this.sight.classList.toggle('is-curious', thing !== null)
    // The words stay until they have faded away.
    if (!thing) return
    this.name.set(FLOTSAM_TEXTS[thing].name)
    this.detail.set(FLOTSAM_TEXTS[thing].detail)
  }

  /** In front of a deposit the gunsight turns into a drill: claws close in and an arc counts down to the next piece. */
  private showDeposit({ deposit }: HudFrame): void {
    this.sight.classList.toggle('is-mining', deposit !== null)
    if (!deposit) return
    this.oreColor.set(ORE_COLORS[deposit.ore])
    this.ore.set(`${ITEM_NAMES[deposit.ore]} ${deposit.left}`)
    this.drilled.set(arc(26, -90, -90 + 360 * deposit.drilled))
  }
}
