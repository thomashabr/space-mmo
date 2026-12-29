import './rush-readout.css'
import { TEXT } from '../content/strings.ts'
import type { HudFrame } from './frame.ts'
import { html, StyleValue, TextValue } from './svg.ts'

/** Free flight has no goal, so there is only the speed, and sometimes a reason to stop. */
export class RushReadout {
  readonly element: HTMLElement
  private readonly place: StyleValue
  private readonly speed: TextValue
  private readonly hint: TextValue
  private readonly signal: TextValue
  private readonly bar: StyleValue

  constructor() {
    const speed = html('strong', 'rush__speed')
    const bar = html('i', 'rush__fill')
    const signal = html('b', 'rush__signal')
    const hint = html('span', '')
    this.element = html('div', 'rush', speed, html('i', 'rush__bar', bar), html('span', 'rush__hint', signal, html('kbd', 'key', TEXT.hud.rushKey), hint))
    this.place = new StyleValue(this.element, 'transform')
    this.speed = new TextValue(speed)
    this.signal = new TextValue(signal)
    this.hint = new TextValue(hint)
    this.bar = new StyleValue(bar, 'transform')
  }

  update({ rush, ship, reticle, seat }: HudFrame): void {
    this.element.classList.toggle('is-shown', rush?.phase === 'charge' || rush?.phase === 'fly')
    if (!rush) return
    const x = ship.x + (reticle.x - ship.x) * seat
    const y = ship.y + (reticle.y - ship.y) * seat
    this.place.set(`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%, calc(var(--r) * 0.62))`)
    this.element.classList.toggle('has-signal', rush.signal !== null)
    this.signal.set(rush.signal ?? '')
    const isFlying = rush.phase === 'fly'
    this.speed.set(isFlying ? TEXT.hud.rushSpeed(rush.speed) : TEXT.hud.rushCharging)
    this.bar.set(`scaleX(${(isFlying ? rush.pace : rush.charge).toFixed(3)})`)
    this.hint.set(isFlying ? (rush.signal ? TEXT.hud.rushLook : TEXT.hud.rushStop) : TEXT.hud.rushCancel)
  }
}
