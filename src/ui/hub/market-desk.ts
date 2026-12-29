import { DESK_NAMES, GOODS_NAMES, HUB_TEXTS } from '../../content/hub.ts'
import { thousands } from '../../content/strings.ts'
import { goodsSign } from '../../hud/loot-signs.ts'
import { html } from '../../hud/svg.ts'
import { HUB_PRICES } from '../../sim/hub.ts'
import { questOf } from '../../sim/quests.ts'
import { ORES, salesOf, valueOf } from '../../sim/shop.ts'
import type { Ore, PilotState } from '../../sim/types.ts'
import { ActionButton, quietButton } from '../action-button.ts'
import { priceTag } from '../purse.ts'
import { type Desk, layDesk } from './desk.ts'

export interface MarketActions {
  close: () => void
  /** Sells everything, or only one kind of ore. */
  sell: (only?: Ore) => void
}

const TEXTS = HUB_TEXTS.market

/** Where ore turns into carats. */
export class MarketDesk implements Desk {
  readonly element: HTMLElement
  private readonly rows: { ore: Ore; amount: HTMLElement; button: HTMLButtonElement; element: HTMLElement }[]
  private readonly note = html('p', 'pick__detail', TEXTS.reserved)
  private readonly all: ActionButton
  private pilot: PilotState | null = null

  constructor(actions: MarketActions) {
    this.all = new ActionButton(() => actions.sell())
    this.rows = ORES.map((ore) => {
      const amount = html('td', 'ledger__amount')
      const button = quietButton(TEXTS.sell, () => actions.sell(ore), 'quiet--small')
      const element = html('tr', '', html('th', '', goodsSign(ore), GOODS_NAMES[ore]), amount, html('td', '', priceTag(HUB_PRICES[ore])), html('td', 'ledger__deal', button))
      return { ore, amount, button, element }
    })
    const table = html(
      'table',
      'ledger',
      html('thead', '', html('tr', '', html('th', '', DESK_NAMES.market), html('th', '', TEXTS.hold), html('th', '', TEXTS.piece), html('th', '', ''))),
      html('tbody', '', ...this.rows.map(({ element }) => element)),
    )
    this.element = layDesk({ id: 'market', onClose: actions.close, list: [html('p', 'room__detail', TEXTS.detail), table], details: [this.note], button: this.all.element }).element
  }

  open(pilot: PilotState): void {
    this.pilot = pilot
    this.refresh()
  }

  refresh(): void {
    const { pilot } = this
    if (!pilot) return
    const sales = salesOf(pilot)
    for (const { ore, amount, button, element } of this.rows) {
      const spare = sales.find(({ item }) => item === ore)?.amount ?? 0
      amount.textContent = pilot.cargo[ore] > 0 ? thousands(pilot.cargo[ore]) : '\u2013'
      element.classList.toggle('is-empty', pilot.cargo[ore] === 0)
      button.disabled = spare === 0
    }
    this.note.hidden = questOf(pilot)?.goal.type !== 'gather'
    this.all.show(sales.length > 0 ? { label: TEXTS.sellAll, value: priceTag(valueOf(sales, HUB_PRICES)) } : { label: TEXTS.empty, progress: 0 })
  }
}
