import { captainName, DESK_NAMES, GOODS_NAMES, HUB_TEXTS } from '../../content/hub.ts'
import { thousands } from '../../content/strings.ts'
import { goodsSign } from '../../hud/loot-signs.ts'
import { moneySign } from '../../hud/money-sign.ts'
import { html } from '../../hud/svg.ts'
import { amountOf, canTake, type Deal, dealsAt, type Goods, isTaken, type Lot } from '../../sim/trading-floor.ts'
import type { PilotState } from '../../sim/types.ts'
import { frontAt } from '../../sim/war.ts'
import { ActionButton } from '../action-button.ts'
import { choiceRow, type Desk, layDesk, markRow, walkList } from './desk.ts'

export interface ExchangeActions {
  close: () => void
  /** Seconds on the clock on the wall. */
  now: () => number
  take: (deal: number, hour: number) => void
}

const TEXTS = HUB_TEXTS.exchange
const HOUR = 3600

const signOf = (goods: Goods): SVGElement => (goods === 'carats' ? moneySign() : goodsSign(goods))
const nameOf = (goods: Goods): string => (goods === 'carats' ? TEXTS.carats : GOODS_NAMES[goods])
const lotTag = ({ goods, amount }: Lot): HTMLElement => {
  const tag = html('span', 'goods', signOf(goods), thousands(amount))
  tag.title = nameOf(goods)
  return tag
}

/** Where captains trade with each other. */
export class Exchange implements Desk {
  readonly element: HTMLElement
  private readonly actions: ExchangeActions
  private readonly list = html('div', 'rows')
  private readonly clock = html('p', 'room__detail')
  private readonly captain = html('h3', 'pick__name')
  private readonly swap = html('div', 'swap')
  private readonly verdict = html('p', 'pick__detail')
  private readonly shake = new ActionButton(() => this.actions.take(this.chosen, this.hour))
  private pilot: PilotState | null = null
  private hour = 0
  private deals: Deal[] = []
  private rows: { id: number; element: HTMLButtonElement }[] = []
  private chosen = 0

  constructor(actions: ExchangeActions) {
    this.actions = actions
    this.list.setAttribute('aria-label', DESK_NAMES.exchange)
    walkList(this.list)
    this.element = layDesk({
      id: 'exchange',
      onClose: actions.close,
      list: [html('p', 'room__detail', TEXTS.detail), this.clock, this.list],
      details: [this.captain, this.swap, this.verdict],
      button: this.shake.element,
    }).element
  }

  open(pilot: PilotState): void {
    this.pilot = pilot
    this.hour = -1
    this.refresh()
  }

  refresh(): void {
    const { pilot } = this
    if (!pilot) return
    const now = this.actions.now()
    const { hour } = frontAt(now)
    if (hour !== this.hour) this.layOut(pilot, hour)
    this.clock.textContent = TEXTS.next(Math.ceil((HOUR - (now % HOUR)) / 60))
    for (const { id, element } of this.rows) {
      const deal = this.deals[id]
      element.dataset.standing = isTaken(pilot, deal, hour) ? 'owned' : canTake(pilot, deal, hour) ? 'affordable' : 'expensive'
      markRow(element, id === this.chosen)
    }
    this.showDeal(pilot, this.deals[this.chosen])
  }

  private layOut(pilot: PilotState, hour: number): void {
    this.hour = hour
    this.deals = dealsAt(hour)
    this.chosen = this.deals.find((deal) => canTake(pilot, deal, hour))?.id ?? 0
    this.rows = this.deals.map(({ id, captain, gives, wants }) => ({
      id,
      element: choiceRow('row--deal', () => this.choose(id), html('span', 'row__name', captainName(captain)), lotTag(wants), html('i', 'row__arrow'), lotTag(gives)),
    }))
    this.list.replaceChildren(...this.rows.map(({ element }) => element))
  }

  private showDeal(pilot: PilotState, deal: Deal): void {
    const { captain, gives, wants, gain } = deal
    const have = amountOf(pilot, wants.goods)
    this.captain.textContent = captainName(captain)
    this.swap.replaceChildren(side(TEXTS.wants, wants, TEXTS.have(thousands(have))), side(TEXTS.gives, gives))
    this.verdict.textContent = TEXTS.better(Math.round(gain * 100))
    if (isTaken(pilot, deal, this.hour)) this.shake.show({ label: TEXTS.done, progress: 0 })
    else if (canTake(pilot, deal, this.hour)) this.shake.show({ label: TEXTS.deal })
    else this.shake.show({ label: TEXTS.missing, value: lotTag({ goods: wants.goods, amount: wants.amount - have }), progress: have / wants.amount })
  }

  private choose(id: number): void {
    this.chosen = id
    this.refresh()
  }
}

const side = (label: string, { goods, amount }: Lot, note = ''): HTMLElement =>
  html('div', 'swap__side', html('span', 'swap__label', label), html('b', 'swap__amount', signOf(goods), thousands(amount)), html('span', 'swap__goods', nameOf(goods)), html('span', 'swap__note', note))
