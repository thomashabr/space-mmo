import { TEXT, thousands } from '../content/strings.ts'
import { GOODS_NAMES } from '../content/hub.ts'
import { LOOT_COLORS, MATERIAL_COLORS } from '../content/looks.ts'
import type { HudFrame } from './frame.ts'
import type { Goods } from './loot-signs.ts'
import { html, TextValue } from './svg.ts'

/** How long the last gain of a kind stays on the list. */
const SHOW_SECONDS = 3.4
const FADE_SECONDS = 0.4

type Wealth = Pick<HudFrame, 'xp' | 'money'>
type Kind = Goods | keyof Wealth

const NAMES: Record<Kind, string> = {
  ...(Object.fromEntries(Object.entries(GOODS_NAMES).map(([item, name]) => [item, name.toLowerCase()])) as Record<Goods, string>),
  money: TEXT.hud.carats,
  xp: TEXT.hud.xp,
}

const COLORS: Record<Kind, string> = { ...LOOT_COLORS, ...MATERIAL_COLORS, money: 'var(--ink)', xp: 'var(--growth)' }

interface Gain {
  element: HTMLElement
  count: TextValue
  amount: number
  age: number
}

/** Everything that just came in, one line for each kind. What follows in quick succession is added up. */
export class Gains {
  readonly element = html('div', 'gains')
  private readonly list = html('div', 'gains__list')
  private readonly hold = html('span', 'gains__hold')
  private readonly holdText: TextValue
  private readonly lines = new Map<Kind, Gain>()
  private last: Wealth | null = null
  /** Seconds since something last went into the hold. */
  private sinceStowed = SHOW_SECONDS

  constructor() {
    this.holdText = new TextValue(this.hold)
    this.element.append(this.list, this.hold)
  }

  /** Call before a new flight. Whatever happens in the city was not earned in space. */
  clear(): void {
    this.last = null
    this.sinceStowed = SHOW_SECONDS
    for (const { element } of this.lines.values()) element.remove()
    this.lines.clear()
  }

  /** Something has arrived on board. */
  collect(item: Goods, amount: number): void {
    this.add(item, amount)
    this.sinceStowed = 0
  }

  private add(kind: Kind, amount: number): void {
    let line = this.lines.get(kind)
    if (!line) {
      const count = html('b', 'gains__count')
      const element = html('span', 'gains__line', count, html('span', 'gains__name', NAMES[kind]))
      element.style.setProperty('--gain', COLORS[kind])
      line = { element, count: new TextValue(count), amount: 0, age: 0 }
      this.lines.set(kind, line)
      this.list.append(element)
    }
    line.amount += amount
    line.age = 0
    line.count.set(`+${thousands(line.amount)}`)
  }

  update({ xp, money, stowed, room }: HudFrame, dt: number): void {
    this.last ??= { xp, money }
    if (money > this.last.money) this.add('money', money - this.last.money)
    if (xp > this.last.xp) this.add('xp', xp - this.last.xp)
    this.last = { xp, money }

    for (const [kind, line] of this.lines) {
      line.age += dt
      line.element.classList.toggle('is-over', line.age > SHOW_SECONDS)
      if (line.age < SHOW_SECONDS + FADE_SECONDS) continue
      line.element.remove()
      this.lines.delete(kind)
    }
    this.sinceStowed += dt
    this.hold.classList.toggle('is-shown', this.sinceStowed < SHOW_SECONDS)
    this.hold.classList.toggle('is-full', stowed >= room)
    this.holdText.set(TEXT.hud.hold(stowed, room))
  }
}
