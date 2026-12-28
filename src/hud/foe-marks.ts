import './foes.css'
import type { FoeMark, HudFrame } from './frame.ts'
import { arc, Attribute, html, path, StyleValue, svg } from './svg.ts'
import { TargetFrame } from './target-frame.ts'

/** Half the size of the frame around a target, in pixels. Keeps a distant ship readable and a close one from filling the screen. */
const FRAME = { least: 22, most: 230, room: 1.15 }
/** Pixels between a ship and the small mark above it. */
const HOVER = 12
const ARROW = 'M-5 -4L0 2L5 -4'

/** One enemy: a small red arrow, and for whoever is being aimed at a frame with its name and what is left of it. */
class FoeTag {
  readonly element: HTMLElement
  private readonly frame: TargetFrame
  private readonly place: StyleValue
  private readonly arrow: StyleValue
  private readonly lock: Attribute
  private readonly lockOpacity: Attribute

  constructor(foe: FoeMark) {
    this.frame = new TargetFrame(foe)
    const lock = svg('g', {}, path('foe__lock', [0, 90, 180, 270].map((angle) => arc(100, angle + 36, angle + 54)).join('')))
    const arrow = svg('svg', { class: 'foe__arrow', viewBox: '-8 -8 16 16', 'aria-hidden': 'true' }, path('foe__arrow-plate', ARROW), path('foe__arrow-line', ARROW))
    const drawing = svg('svg', { class: 'foe__drawing', width: 2, height: 2, viewBox: '-1 -1 2 2', 'aria-hidden': 'true' }, this.frame.corners, lock)
    this.element = html('div', 'foe', arrow, drawing, this.frame.label)
    this.place = new StyleValue(this.element, 'transform')
    this.arrow = new StyleValue(arrow, 'transform')
    this.lock = new Attribute(lock, 'transform')
    this.lockOpacity = new Attribute(lock, 'opacity')
  }

  update(foe: FoeMark, lock: number): void {
    const { classList } = this.element
    classList.toggle('is-hidden', !foe.onScreen)
    classList.toggle('is-target', foe.targeted)
    classList.toggle('is-locked', foe.targeted && lock === 1)
    if (!foe.onScreen) return
    this.place.set(`translate3d(${foe.x.toFixed(1)}px,${foe.y.toFixed(1)}px,0)`)
    if (!foe.targeted) {
      this.arrow.set(`translateY(${(-Math.min(foe.extent.y, FRAME.most) - HOVER).toFixed(1)}px)`)
      this.lockOpacity.set('0')
      return
    }
    const [width, height] = [foe.extent.x, foe.extent.y].map((half) => Math.round(Math.min(FRAME.most, Math.max(FRAME.least, half * FRAME.room))))
    this.frame.update(foe, width, height)
    // Four arcs turn and close in on the target while a missile takes aim.
    this.lock.set(`rotate(${((1 - lock) * 90).toFixed(1)}) scale(${((width / 100) * (1.7 - lock * 0.95)).toFixed(3)})`)
    this.lockOpacity.set(lock > 0.02 ? (0.35 + lock * 0.65).toFixed(2) : '0')
  }
}

export class FoeMarks {
  readonly element = html('div', 'foes')
  private readonly tags = new Map<number, FoeTag>()

  update({ foes, lock }: HudFrame): void {
    for (const foe of foes) {
      let tag = this.tags.get(foe.id)
      if (!tag) {
        tag = new FoeTag(foe)
        this.tags.set(foe.id, tag)
        this.element.append(tag.element)
      }
      tag.update(foe, lock)
    }
    for (const [id, tag] of this.tags) {
      if (foes.some((foe) => foe.id === id)) continue
      tag.element.remove()
      this.tags.delete(id)
    }
  }
}
