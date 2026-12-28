import type { HudFrame } from './frame.ts'
import { html, StyleValue, TextValue } from './svg.ts'

/** What the ship shoots with: the gun and how soon it is ready again, and one slot for each missile. */
export class GunPanel {
  readonly element: HTMLElement
  private readonly name: TextValue
  private readonly rank: TextValue
  private readonly ready: StyleValue
  private readonly slots = html('div', 'guns__missiles')
  private fills: StyleValue[] = []

  constructor() {
    const name = html('b', 'guns__name')
    const rank = html('span', 'guns__rank')
    const ready = html('i', '')
    this.element = html('div', 'guns', html('div', 'guns__title', name, rank), html('i', 'bar guns__ready', ready), this.slots)
    this.name = new TextValue(name)
    this.rank = new TextValue(rank)
    this.ready = new StyleValue(ready, 'transform')
  }

  update({ gun, missiles, launcher, loading }: HudFrame): void {
    this.name.set(gun.name)
    this.rank.set(gun.rank)
    this.ready.set(`scaleX(${gun.ready.toFixed(2)})`)
    if (this.fills.length !== launcher) this.build(launcher)
    // The one being loaded grows from below.
    this.fills.forEach((fill, i) => fill.set(`scaleY(${(i < missiles ? 1 : i === missiles ? loading * 0.85 : 0).toFixed(2)})`))
  }

  private build(count: number): void {
    const fills = Array.from({ length: count }, () => html('i', ''))
    this.slots.replaceChildren(...fills.map((fill) => html('i', 'guns__slot', fill)))
    this.fills = fills.map((fill) => new StyleValue(fill, 'transform'))
  }
}
