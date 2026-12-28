import { PLACE_TEXTS } from '../content/galaxy.ts'
import { TEXT } from '../content/strings.ts'
import type { HudFrame } from './frame.ts'
import { html, StyleValue, TextValue } from './svg.ts'

/**
 * During a jump only one thing matters: where to. The name takes the place of the
 * speed inside the ring, and once the ship is off it grows and stretches.
 */
export class TravelReadout {
  readonly element: HTMLElement
  private readonly place: StyleValue
  private readonly phase: TextValue
  private readonly name: TextValue
  private readonly stretch: StyleValue
  private readonly bar: StyleValue

  constructor() {
    const phase = html('span', 'travel__phase')
    const name = html('strong', 'travel__name')
    const bar = html('i', 'travel__fill')
    const hint = html('span', 'travel__hint', html('kbd', 'key', TEXT.hud.jumpKey), TEXT.hud.cancelJump)
    this.element = html('div', 'travel', name, html('i', 'travel__bar', bar), phase, hint)
    this.place = new StyleValue(this.element, 'transform')
    this.phase = new TextValue(phase)
    this.name = new TextValue(name)
    this.stretch = new StyleValue(name, 'font-stretch')
    this.bar = new StyleValue(bar, 'transform')
  }

  update({ travel, cruise, ship, reticle, seat }: HudFrame): void {
    this.element.classList.toggle('is-shown', travel !== null)
    if (!travel) return
    const x = ship.x + (reticle.x - ship.x) * seat
    const y = ship.y + (reticle.y - ship.y) * seat
    this.place.set(`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%, calc(var(--r) * 0.4))`)
    this.element.classList.toggle('is-cruising', travel.phase === 'under way')
    this.name.set(PLACE_TEXTS[travel.to].name)
    this.stretch.set(`${Math.round(76 + cruise * 49)}%`)
    this.bar.set(`scaleX(${travel.progress.toFixed(3)})`)
    this.phase.set(travel.phase === 'align' ? TEXT.hud.aligning : travel.left)
  }
}
