import { FLOCK } from '../content/flock.ts'
import { ORE_COLORS } from '../content/looks.ts'
import { ITEM_NAMES } from '../content/story.ts'
import { formatMoney, TEXT, thousands } from '../content/strings.ts'
import type { HudFrame, OfferInfo } from './frame.ts'
import { flockSign } from './friend-marks.ts'
import { moneySign } from './money-sign.ts'
import { html, TextValue } from './svg.ts'

/** How long a finished deal stays on the board. */
const SOLD_SECONDS = 1.8

function createLine({ ore, amount, price, isShort }: OfferInfo['lines'][number]): HTMLElement {
  const line = html('span', `offer__line${isShort ? ' is-short' : ''}`, html('b', 'offer__ore', ITEM_NAMES[ore]), html('span', 'offer__count', `${amount} × ${price}`), html('span', 'offer__value', thousands(amount * price)))
  line.style.setProperty('--ore', ORE_COLORS[ore])
  return line
}

/** What somebody nearby pays for the cargo, or that the city is open. Thumbs tap it, everybody else has a key. */
export class PriceBoard {
  readonly element: HTMLButtonElement
  private readonly buyer: TextValue
  private readonly detail: TextValue
  private readonly action: TextValue
  private readonly sum: TextValue
  private readonly total: HTMLElement
  private readonly lines = html('span', 'offer__lines')
  private written = ''
  private soldFor = 0

  constructor(onTrade: () => void) {
    const buyer = html('b', 'offer__buyer')
    const detail = html('span', 'offer__detail')
    const action = html('span', 'offer__action')
    const sum = html('b', 'offer__sum')
    const total = html('span', 'offer__total', moneySign(), sum)
    this.element = html(
      'button',
      'offer',
      html('span', 'offer__head', flockSign('offer__sign'), buyer),
      detail,
      this.lines,
      html('span', 'offer__deal', html('kbd', 'key', TEXT.hud.tradeKey), action, total),
    )
    this.element.type = 'button'
    // The keyboard belongs to the ship.
    this.element.tabIndex = -1
    this.element.addEventListener('click', onTrade)
    this.buyer = new TextValue(buyer)
    this.detail = new TextValue(detail)
    this.action = new TextValue(action)
    this.sum = new TextValue(sum)
    this.total = total
  }

  /** Leaves the last offer on the board for a moment, crossed out. */
  close(): void {
    this.soldFor = SOLD_SECONDS
  }

  update({ offer, travel, alive }: HudFrame, dt: number): void {
    this.soldFor = Math.max(0, this.soldFor - dt)
    const isSold = this.soldFor > 0
    const isOpen = offer !== null && travel === null && alive
    const { classList } = this.element
    classList.toggle('is-sold', isSold)
    classList.toggle('is-shown', isOpen || isSold)
    if (isSold) this.action.set(FLOCK.sold)
    else if (isOpen) this.write(offer)
  }

  private write(offer: OfferInfo): void {
    this.action.set(offer.action)
    this.buyer.set(offer.buyer)
    this.detail.set(offer.detail)
    this.sum.set(thousands(offer.sum ?? 0))
    this.total.hidden = offer.sum === null
    const content = JSON.stringify([offer.buyer, offer.lines])
    if (content === this.written) return
    this.written = content
    this.lines.replaceChildren(...offer.lines.map(createLine))
    this.element.setAttribute('aria-label', offer.sum === null ? `${offer.action}: ${offer.buyer}` : FLOCK.sellFor(formatMoney(offer.sum)))
  }
}
