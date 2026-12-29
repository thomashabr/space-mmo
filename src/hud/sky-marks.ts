import './sky-marks.css'
import type { HudFrame, SkyMark } from './frame.ts'
import { html, StyleValue, TextValue } from './svg.ts'

/** Names closer to each other than this many pixels would run into each other. */
const APART = { x: 150, y: 34 }

class SkyTag {
  readonly element: HTMLElement
  private readonly place: StyleValue
  private readonly name: TextValue
  private readonly detail: TextValue

  constructor() {
    const name = html('b', 'sky-mark__name')
    const detail = html('span', 'sky-mark__detail')
    this.element = html('div', 'sky-mark', html('i', 'sky-mark__dot'), html('div', 'sky-mark__words', name, detail))
    this.place = new StyleValue(this.element, 'transform')
    this.name = new TextValue(name)
    this.detail = new TextValue(detail)
  }

  show(mark: SkyMark, isNamed: boolean): void {
    this.element.classList.toggle('is-bare', !isNamed)
    this.element.dataset.kind = mark.kind
    this.place.set(`translate3d(${mark.x.toFixed(1)}px,${mark.y.toFixed(1)}px,0)`)
    this.name.set(mark.name)
    this.detail.set(mark.detail)
  }
}

/** The names of planets and places, right where they are in the sky. */
export class SkyMarks {
  readonly element = html('div', 'sky-marks')
  private readonly tags = new Map<string, SkyTag>()

  update({ sky }: HudFrame): void {
    this.element.classList.toggle('is-shown', sky.length > 0)
    const visible = sky.filter(({ onScreen }) => onScreen)
    // The closest ones come first and keep their names.
    const named: SkyMark[] = []
    for (const mark of visible) if (!named.some(({ x, y }) => Math.abs(x - mark.x) < APART.x && Math.abs(y - mark.y) < APART.y)) named.push(mark)
    for (const mark of visible) this.tagOf(mark.id).show(mark, named.includes(mark))
    for (const [id, { element }] of this.tags) element.hidden = !visible.some((mark) => mark.id === id)
  }

  private tagOf(id: string): SkyTag {
    let tag = this.tags.get(id)
    if (!tag) {
      tag = new SkyTag()
      this.tags.set(id, tag)
      this.element.append(tag.element)
    }
    return tag
  }
}
