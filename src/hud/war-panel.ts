import './war.css'
import { formatClock, thousands } from '../content/strings.ts'
import { ORDER_TEXTS, SIDES, WAR_TEXTS } from '../content/war.ts'
import type { FlagshipMark, HudFrame, OrderInfo, SideInfo, WarInfo } from './frame.ts'
import { html, StyleValue, svg, TextValue } from './svg.ts'
import { TargetFrame } from './target-frame.ts'

/** One side of the panel. Both bars grow away from the clock in the middle. */
class SideBar {
  readonly element: HTMLElement
  private readonly name: TextValue
  private readonly count: TextValue
  private readonly unit: TextValue
  private readonly share: StyleValue

  constructor(side: 'ours' | 'theirs') {
    const name = html('b', 'war__name')
    const count = html('span', '')
    const unit = html('span', 'war__unit')
    const share = html('i', '')
    this.element = html('div', `war__side war__side--${side}`, html('div', 'war__words', name, html('span', 'war__count', count, unit)), html('i', 'bar war__bar', share))
    this.name = new TextValue(name)
    this.count = new TextValue(count)
    this.unit = new TextValue(unit)
    this.share = new StyleValue(share, 'transform')
  }

  update({ faction }: SideInfo, count: string, share: number, unit = ''): void {
    this.name.set(SIDES[faction].name)
    this.count.set(count)
    this.unit.set(unit)
    this.share.set(`scaleX(${Math.min(1, share).toFixed(3)})`)
  }
}

/** What the commander wants, below the clock: the task, how many are left and how much time there is. */
class OrderLine {
  readonly element: HTMLElement
  private readonly title: TextValue
  private readonly count: TextValue
  private readonly clock: TextValue

  constructor() {
    const title = html('b', 'order__title')
    const count = html('span', 'order__count')
    const clock = html('span', 'order__clock')
    this.element = html('div', 'order', title, count, clock)
    this.title = new TextValue(title)
    this.count = new TextValue(count)
    this.clock = new TextValue(clock)
  }

  update(order: OrderInfo | null): void {
    this.element.classList.toggle('is-shown', order !== null)
    // The words stay while the line fades out.
    if (!order) return
    this.title.set(ORDER_TEXTS[order.kind].title)
    this.count.set(order.total > 1 ? WAR_TEXTS.ordersLeft(order.count) : '')
    this.clock.set(formatClock(order.left))
  }
}

/** The state of the battle along the upper edge. Once the shield is broken, the bar of the enemy shows what is left of their flagship. */
export class WarPanel {
  readonly element: HTMLElement
  private readonly ours = new SideBar('ours')
  private readonly theirs = new SideBar('theirs')
  private readonly order = new OrderLine()
  private readonly title: TextValue
  private readonly clock: TextValue

  constructor() {
    const title = html('span', 'war__title')
    const clock = html('b', 'war__clock')
    this.element = html('div', 'war', this.ours.element, html('div', 'war__middle', title, clock, this.order.element), this.theirs.element)
    this.title = new TextValue(title)
    this.clock = new TextValue(clock)
  }

  update(war: WarInfo | null): void {
    const isOn = war?.stage === 'clash' || war?.stage === 'breach'
    const { classList } = this.element
    classList.toggle('is-shown', isOn)
    classList.toggle('is-breach', war?.stage === 'breach')
    this.order.update(war?.order ?? null)
    if (!war || !isOn) return
    const { system, stage, left, ours, theirs, prey, isFalling, flagship } = war
    this.title.set(stage === 'clash' ? WAR_TEXTS.clash(system) : isFalling ? WAR_TEXTS.falling(prey) : WAR_TEXTS.breach(prey))
    this.clock.set(formatClock(left).padStart(5, '0'))
    this.ours.update(ours, thousands(ours.score), ours.share)
    if (stage === 'clash') this.theirs.update(theirs, thousands(theirs.score), theirs.share)
    else if (flagship && flagship.covers > 0) this.theirs.update(theirs, String(flagship.covers), flagship.hull, WAR_TEXTS.projectors(flagship.covers))
    else this.theirs.update(theirs, '', flagship?.hull ?? 0, flagship ? WAR_TEXTS.noProjectors : '')
    classList.toggle('is-open', flagship?.covers === 0)
  }
}

/** Share of the ship the corners enclose. Masts and chimneys stick out. */
const ENCLOSED = 0.82
/** Closer than this the flagship fills the screen, and everybody knows what it is. Share of the window. */
const FILLS = 0.36

/** The prize of the whole battle, framed like any other target. */
export class FlagshipTag {
  readonly element = html('div', 'foe is-target flagship')
  private readonly place = new StyleValue(this.element, 'transform')
  private frame: TargetFrame | null = null
  private note: TextValue | null = null
  private shown = ''

  update({ war, foes }: HudFrame): void {
    const flagship = war?.flagship ?? null
    const isInTheWay = foes.some(({ targeted, mounted, onScreen }) => targeted && mounted && onScreen)
    const isShown = flagship !== null && flagship.onScreen && !isInTheWay && flagship.extent.x < window.innerWidth * FILLS
    this.element.classList.toggle('is-hidden', !isShown)
    if (!flagship || !isShown) return
    if (flagship.name !== this.shown) this.build(flagship)
    this.place.set(`translate3d(${flagship.x.toFixed(1)}px,${flagship.y.toFixed(1)}px,0)`)
    this.note?.set(war?.stage === 'breach' ? WAR_TEXTS.prey : war?.stage === 'clash' ? WAR_TEXTS.sealed : '')
    this.frame?.update(flagship, Math.round(flagship.extent.x * ENCLOSED), Math.round(flagship.extent.y * ENCLOSED))
  }

  private build(flagship: FlagshipMark): void {
    const note = html('span', 'flagship__note')
    this.shown = flagship.name
    this.note = new TextValue(note)
    this.frame = new TargetFrame(flagship, { cornerLength: 17, note })
    this.element.replaceChildren(svg('svg', { class: 'foe__drawing', width: 2, height: 2, viewBox: '-1 -1 2 2', 'aria-hidden': 'true' }, this.frame.corners), this.frame.label)
  }
}
