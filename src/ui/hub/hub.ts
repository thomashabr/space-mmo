import './hub.css'
import './room.css'
import { DESK_NAMES, type DeskId, HUB_TEXTS } from '../../content/hub.ts'
import { textOf } from '../../content/story.ts'
import { SHIP_NAMES } from '../../content/strings.ts'
import { PART_TEXTS, WORKSHOP } from '../../content/workshop.ts'
import { html } from '../../hud/svg.ts'
import type { Room } from '../../render/turntable.ts'
import { CRAFTABLE, craftOf } from '../../sim/craft.ts'
import { HUB_PRICES } from '../../sim/hub.ts'
import { partsFor, SLOTS } from '../../sim/parts.ts'
import { levelOf } from '../../sim/pilot.ts'
import { questOf } from '../../sim/quests.ts'
import { canPay, rankOf, salesOf, standingOf, upgradeOf, valueOf } from '../../sim/shop.ts'
import { canTake, dealsAt } from '../../sim/trading-floor.ts'
import type { PartId, PilotState, Slot } from '../../sim/types.ts'
import { frontAt } from '../../sim/war.ts'
import { ActionButton } from '../action-button.ts'
import { priceTag, Purse } from '../purse.ts'
import type { Desk } from './desk.ts'
import { Exchange, type ExchangeActions } from './exchange.ts'
import { Foundry, type FoundryActions } from './foundry.ts'
import { MarketDesk, type MarketActions } from './market-desk.ts'
import { PartsDesk, type PartsActions } from './parts-desk.ts'
import { PilotDesk, type PilotActions } from './pilot-desk.ts'

type DeskActions = Omit<PartsActions & FoundryActions & MarketActions & ExchangeActions & PilotActions, 'close'>

export interface HubActions extends DeskActions {
  launch: () => void
  /** Moves the camera to the parts of one slot, or back to the whole ship. */
  look: (slot: Slot | null) => void
}

const DESKS = Object.keys(DESK_NAMES) as DeskId[]
const isSlot = (id: DeskId): id is Slot => (SLOTS as readonly DeskId[]).includes(id)

interface MenuItem {
  id: DeskId
  element: HTMLButtonElement
  value: HTMLElement
}

/** The menu of the city: the ship lies at its berth, a list of places on one side, and whatever is open on the other. */
export class Hub {
  readonly element: HTMLElement
  /** The free area where the ship can be turned by dragging. */
  readonly stage = html('div', 'hub__stage')
  private readonly actions: HubActions
  private readonly menu: MenuItem[]
  private readonly nav: HTMLElement
  private readonly panel = html('div', 'hub__panel')
  private readonly head: HTMLElement
  private readonly ship = html('h1', 'hub__ship')
  private readonly quest = html('p', 'hub__quest')
  private readonly purse = new Purse()
  private readonly desks: Record<DeskId, Desk>
  private pilot: PilotState | null = null
  private openId: DeskId | null = null

  constructor(actions: HubActions) {
    this.actions = actions
    const close = () => this.closeDesk()
    const parts = new PartsDesk({ ...actions, close })
    this.desks = {
      hull: parts,
      gun: parts,
      engine: parts,
      coat: parts,
      foundry: new Foundry({ ...actions, close }),
      market: new MarketDesk({ ...actions, close }),
      exchange: new Exchange({ ...actions, close }),
      pilot: new PilotDesk({ ...actions, close }),
    }
    this.menu = DESKS.map((id, i) => {
      const value = html('span', 'menu__value')
      const element = html('button', 'menu__item', html('span', 'menu__name', DESK_NAMES[id]), value)
      element.type = 'button'
      element.style.setProperty('--i', String(i))
      element.addEventListener('click', () => (id === this.openId ? this.closeDesk() : this.openDesk(id)))
      return { id, element, value }
    })
    const launch = new ActionButton(actions.launch)
    launch.show({ label: HUB_TEXTS.takeOff })
    const list = html('div', 'menu', ...this.menu.map(({ element }) => element))
    this.nav = html(
      'nav',
      'hub__nav',
      this.ship,
      list,
      html('div', 'hub__launch', this.quest, launch.element, html('p', 'hub__turn', html('i', 'phone-icon'), HUB_TEXTS.turnPhone)),
    )
    this.nav.setAttribute('aria-label', HUB_TEXTS.menu)
    this.head = html('header', 'hub__head', html('span', 'hub__city', HUB_TEXTS.name), this.purse.element)
    this.element = html('section', 'hub', this.stage, this.head, this.nav, this.panel)
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.isDeskOpen) this.closeDesk()
    })
  }

  get isDeskOpen(): boolean {
    return this.openId !== null
  }

  /** What the words leave free of the screen, as shares of it. The ship belongs there. */
  get room(): Room {
    const { innerWidth: width, innerHeight: height } = window
    const nav = this.nav.getBoundingClientRect()
    const panel = this.isDeskOpen ? this.panel.getBoundingClientRect() : null
    const top = this.head.getBoundingClientRect().bottom / height
    // On a tall screen everything stands below the ship.
    if (width < height) return { left: 0, right: 1, top, bottom: nav.top / height }
    return { left: nav.right / width, right: panel ? panel.left / width : 1, top, bottom: 1 }
  }

  /** Call whenever the pilot comes home. */
  show(pilot: PilotState): void {
    this.pilot = pilot
    this.setDesk(null)
    this.refresh()
  }

  /** Call after money, parts or goods have changed. */
  refresh(): void {
    const { pilot } = this
    if (!pilot) return
    this.purse.show(pilot.money)
    this.ship.textContent = SHIP_NAMES[pilot.fit.hull]
    const quest = questOf(pilot)
    if (quest) {
      const { title, goal } = textOf(quest)
      this.quest.replaceChildren(html('b', '', title), goal)
    }
    for (const { id, element, value } of this.menu) {
      const { words, isTempting } = this.describe(pilot, id)
      value.replaceChildren(words)
      element.classList.toggle('is-tempting', isTempting)
    }
    if (this.openId) this.desks[this.openId].refresh()
  }

  /** What stands behind a name in the menu, and whether something is waiting there. */
  private describe(pilot: PilotState, id: DeskId): { words: Node | string; isTempting: boolean } {
    if (isSlot(id)) {
      const part = pilot.fit[id]
      const upgrade = upgradeOf(pilot, part)
      const isTempting = (upgrade !== null && canPay(pilot, upgrade)) || (id !== 'coat' && partsFor(id).some((other) => standingOf(pilot, other) === 'affordable'))
      return { words: nameOf(pilot, part), isTempting }
    }
    switch (id) {
      case 'foundry': {
        const ready = CRAFTABLE.filter((part) => craftOf(pilot, part) === 'ready').length
        return { words: ready > 0 ? HUB_TEXTS.ready(ready) : '', isTempting: ready > 0 }
      }
      case 'market': {
        const sales = salesOf(pilot)
        return { words: sales.length > 0 ? priceTag(valueOf(sales, HUB_PRICES)) : '', isTempting: sales.length > 0 }
      }
      case 'exchange': {
        const { hour } = frontAt(this.actions.now())
        const open = dealsAt(hour).filter((deal) => canTake(pilot, deal, hour)).length
        return { words: open > 0 ? HUB_TEXTS.offers(open) : '', isTempting: false }
      }
      default:
        return { words: HUB_TEXTS.level(levelOf(pilot.xp).level), isTempting: false }
    }
  }

  private openDesk(id: DeskId): void {
    const { pilot } = this
    if (!pilot) return
    if (!isSlot(id)) this.actions.preview(null)
    this.setDesk(id)
    this.desks[id].open(pilot, id)
    // The slots share a desk, and a new one starts at the top.
    this.panel.querySelector('.room__list')?.scrollTo(0, 0)
    this.actions.look(isSlot(id) ? id : null)
  }

  private closeDesk(): void {
    const item = this.menu.find(({ id }) => id === this.openId)
    this.setDesk(null)
    this.actions.preview(null)
    this.actions.look(null)
    item?.element.focus({ preventScroll: true })
  }

  private setDesk(id: DeskId | null): void {
    this.openId = id
    if (id) this.panel.replaceChildren(this.desks[id].element)
    this.element.classList.toggle('is-open', id !== null)
    for (const item of this.menu) item.element.setAttribute('aria-pressed', String(item.id === id))
    // On a phone the menu is a row that does not fit on the screen.
    this.menu.find((item) => item.id === id)?.element.scrollIntoView({ block: 'nearest', inline: 'center' })
  }
}

const nameOf = (pilot: PilotState, part: PartId): string => `${PART_TEXTS[part].name} ${WORKSHOP.rank(rankOf(pilot, part))}`.trim()
