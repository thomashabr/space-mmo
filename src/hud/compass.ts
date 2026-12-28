import './compass.css'
import type { CompassMark, HudFrame } from './frame.ts'
import { html, path, StyleValue, svg, TextValue } from './svg.ts'

/** Degrees that fit on the strip to either side of the middle. */
const SPAN = 80
const TICK = 2
/** The pattern of long and short ticks repeats itself after this many degrees, so the strip only ever slides a little. */
const PERIOD = 20
const MARK_LIMIT = 6
/** Names closer than this many pixels would run into each other. The less important one keeps only its sign. */
const APART = 118

const DIAMOND = 'M0 -7L5 0L0 7L-5 0Z'

function drawTicks(): string {
  let d = ''
  for (let angle = -SPAN - PERIOD; angle <= SPAN + PERIOD; angle += TICK) d += `M${angle} 0V${angle % 20 === 0 ? 10 : angle % 10 === 0 ? 6.5 : 4}`
  return d
}

class MarkTag {
  readonly element: HTMLElement
  private readonly place: StyleValue
  private readonly opacity: StyleValue
  private readonly name: TextValue
  private readonly detail: TextValue

  constructor() {
    const name = html('b', 'compass__name')
    const detail = html('span', 'compass__detail')
    this.element = html('div', 'compass__mark', svg('svg', { viewBox: '-9 -9 18 18', class: 'compass__sign', 'aria-hidden': 'true' }, path('compass__diamond', DIAMOND)), html('div', 'compass__words', name, detail))
    this.place = new StyleValue(this.element, 'transform')
    this.opacity = new StyleValue(this.element, 'opacity')
    this.name = new TextValue(name)
    this.detail = new TextValue(detail)
  }

  hide(): void {
    this.opacity.set('0')
  }

  /** `at` runs from -1 at the left end of the strip to 1 at the right one. */
  show({ kind, name, detail }: CompassMark, at: number, half: number, isNamed: boolean): void {
    this.element.dataset.kind = kind
    this.element.classList.toggle('is-named', isNamed)
    this.place.set(`translate3d(${(at * half).toFixed(1)}px,0,0)`)
    this.opacity.set(Math.min(1, (1 - Math.abs(at)) * 6).toFixed(2))
    this.name.set(name)
    this.detail.set(detail)
  }
}

/** The horizon as a strip along the upper edge. Only what matters has a name on it. */
export class Compass {
  readonly element: HTMLElement
  private readonly strip: StyleValue
  private readonly marks = Array.from({ length: MARK_LIMIT }, () => new MarkTag())
  private half = 0

  constructor() {
    const reach = SPAN + PERIOD
    const ticks = svg('svg', { viewBox: `${-reach} 0 ${reach * 2} 10`, preserveAspectRatio: 'none', class: 'compass__ticks', 'aria-hidden': 'true' }, path('compass__lines', drawTicks()))
    ticks.style.width = `${(reach / SPAN) * 100}%`
    this.strip = new StyleValue(ticks, 'transform')
    this.element = html('div', 'compass', html('div', 'compass__strip', ticks), html('div', 'compass__marks', ...this.marks.map(({ element }) => element)))
    new ResizeObserver(([entry]) => (this.half = entry.contentRect.width / 2)).observe(this.element)
  }

  update({ heading, bearings }: HudFrame): void {
    const slip = ((heading % PERIOD) + PERIOD) % PERIOD
    this.strip.set(`translateX(${((-slip / (2 * (SPAN + PERIOD))) * 100).toFixed(3)}%)`)
    const named: number[] = []
    this.marks.forEach((mark, i) => {
      const bearing = bearings[i]
      const at = bearing ? bearing.bearing / SPAN : 2
      if (!bearing || Math.abs(at) > 1) {
        mark.hide()
        return
      }
      // The list begins with the most important one.
      const isNamed = named.every((other) => Math.abs(other - at) * this.half > APART)
      if (isNamed) named.push(at)
      mark.show(bearing, at, this.half, isNamed)
    })
  }
}
