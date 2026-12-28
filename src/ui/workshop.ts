import './workshop.css'
import { thousands } from '../content/strings.ts'
import { PART_TEXTS, SLOT_NAMES, WORKSHOP } from '../content/workshop.ts'
import { goodsCount } from '../hud/loot-signs.ts'
import { html, path, svg } from '../hud/svg.ts'
import { offerOf, partsFor, SALVAGE, slotOf, SLOTS } from '../sim/parts.ts'
import { levelOf } from '../sim/pilot.ts'
import { canPay, rankOf, type Standing, standingOf, upgradeOf } from '../sim/shop.ts'
import type { PartId, PilotState, Slot } from '../sim/types.ts'
import { createDial, sectorSign } from './part-dial.ts'
import { shareOf, type Trait, TRAITS } from './part-traits.ts'
import { priceTag, Purse } from './purse.ts'
import { RoundButton, type RoundButtonState } from './round-button.ts'

export interface WorkshopActions {
  close: () => void
  /** The camera should move to the parts of this slot. */
  look: (slot: Slot) => void
  /** Puts a part on the ship just to see it. */
  preview: (part: PartId) => void
  /** Mounts a part and buys it first if need be. */
  acquire: (part: PartId) => void
  improve: (part: PartId) => void
}

/** Which way the arrow keys walk along the shelf. */
const STEPS: Partial<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

const backArrow = () => svg('svg', { viewBox: '-12 -12 24 24', 'aria-hidden': 'true' }, path('workshop__arrow', 'M4 -8L-4 0L4 8'))

/** Below a part on the shelf: what it takes to have it. */
function describe(part: PartId, standing: Standing): HTMLElement {
  const { price, level } = offerOf(part)
  switch (standing) {
    case 'mounted':
      return html('span', 'shelf__state', WORKSHOP.onShip)
    case 'owned':
      return html('span', 'shelf__state', WORKSHOP.inHangar)
    case 'locked':
      return html('span', 'shelf__state', WORKSHOP.level(level))
    case 'trophy':
      return html('span', 'shelf__state', WORKSHOP.toWin)
    default:
      return priceTag(price, 'shelf__state')
  }
}

/** How much of what an upgrade takes is there, as the share of whatever is missing most. */
function readinessOf(pilot: PilotState, part: PartId): number {
  const upgrade = upgradeOf(pilot, part)
  if (!upgrade) return 1
  return Math.min(pilot.money / upgrade.price, ...SALVAGE.map((item) => (upgrade[item] > 0 ? pilot.stock[item] / upgrade[item] : 1)))
}

/** A mounted part is not the end of it. Salvage makes it better. */
function improvementFor(pilot: PilotState, part: PartId): RoundButtonState {
  const upgrade = upgradeOf(pilot, part)
  if (!upgrade) return { label: rankOf(pilot, part) > 1 ? WORKSHOP.perfect : WORKSHOP.mounted, progress: 1 }
  const value = WORKSHOP.rank(rankOf(pilot, part) + 1)
  return { label: WORKSHOP.improve, value, progress: canPay(pilot, upgrade) ? undefined : readinessOf(pilot, part) }
}

const isShort = (have: number, need: number): string => (have < need ? 'is-short' : '')

/** What the next rank takes and how much of it there is. */
function createRecipe(pilot: PilotState, part: PartId): HTMLElement[] {
  const upgrade = upgradeOf(pilot, part)
  if (!upgrade || pilot.fit[slotOf(part)] !== part) return []
  const goods = SALVAGE.filter((item) => upgrade[item] > 0).map((item) =>
    goodsCount(item, `${thousands(pilot.stock[item])}\u2009/\u2009${upgrade[item]}`, isShort(pilot.stock[item], upgrade[item])),
  )
  return [html('span', 'recipe__label', WORKSHOP.recipe), ...goods, priceTag(upgrade.price, `goods ${isShort(pilot.money, upgrade.price)}`)]
}

/** What the big button says and how much is still missing. */
function dealFor(pilot: PilotState, part: PartId): RoundButtonState {
  const { price, level } = offerOf(part)
  switch (standingOf(pilot, part)) {
    case 'affordable':
      return { label: WORKSHOP.buy, value: priceTag(price) }
    case 'owned':
      return { label: WORKSHOP.mount }
    case 'mounted':
      return improvementFor(pilot, part)
    case 'expensive':
      return { label: WORKSHOP.missing, value: priceTag(price - pilot.money), progress: pilot.money / price }
    case 'locked':
      return { label: WORKSHOP.fromLevel, value: String(level), progress: levelOf(pilot.xp).level / level }
    case 'trophy':
      return { label: WORKSHOP.trophy, progress: 0 }
  }
}

interface Ranked {
  part: PartId
  rank: number
}

/** How good the chosen part is at one thing. A notch marks what the ship can do now. */
class TraitRow {
  readonly element: HTMLElement
  private readonly trait: Trait
  private readonly bar = html('span', 'trait__bar', html('i', 'trait__fill'), html('i', 'trait__change'), html('i', 'trait__notch'))
  private readonly change = html('span', 'trait__percent')

  constructor(trait: Trait, index: number) {
    this.trait = trait
    this.element = html('li', 'trait', sectorSign(index), html('span', 'trait__name', WORKSHOP.traits[trait]), this.bar, this.change)
  }

  show({ part, rank }: Ranked, mounted: Ranked): void {
    const share = shareOf(part, this.trait, rank)
    const now = shareOf(mounted.part, this.trait, mounted.rank)
    const percent = Math.round((share / now - 1) * 100)
    this.element.classList.toggle('is-better', percent > 0)
    this.element.classList.toggle('is-worse', percent < 0)
    this.bar.style.setProperty('--share', share.toFixed(3))
    this.bar.style.setProperty('--now', now.toFixed(3))
    this.change.textContent = percent === 0 ? '' : `${percent > 0 ? '+' : '\u2212'}${Math.abs(percent)}\u00a0%`
  }
}

interface ShelfItem {
  part: PartId
  element: HTMLButtonElement
  name: HTMLElement
  state: HTMLElement
}

/** Where ships, guns, engines and coats of paint are tried on, bought and mounted. */
export class Workshop {
  readonly element: HTMLElement
  private readonly actions: WorkshopActions
  private readonly tabs: { slot: Slot; element: HTMLButtonElement }[]
  private readonly purse = new Purse()
  private readonly name = html('h2', 'workshop__name')
  private readonly detail = html('p', 'workshop__detail')
  private readonly shelf = html('div', 'shelf')
  private readonly traits = html('ul', 'traits')
  private readonly recipe = html('p', 'recipe')
  private readonly deal = new RoundButton(() => this.settle())
  private pilot: PilotState | null = null
  private slot: Slot = 'gun'
  private chosen: PartId = 'hail'
  private items: ShelfItem[] = []
  private rows: TraitRow[] = []

  constructor(actions: WorkshopActions) {
    this.actions = actions
    const back = html('button', 'workshop__back', backArrow())
    back.type = 'button'
    back.setAttribute('aria-label', WORKSHOP.back)
    back.addEventListener('click', actions.close)
    this.tabs = SLOTS.map((slot) => {
      const element = html('button', 'workshop__tab', SLOT_NAMES[slot])
      element.type = 'button'
      element.addEventListener('click', () => this.enter(slot))
      return { slot, element }
    })
    this.shelf.setAttribute('role', 'radiogroup')
    this.shelf.addEventListener('keydown', (event) => this.walk(event))
    this.element = html(
      'div',
      'hangar__card workshop',
      html('div', 'workshop__top', back, ...this.tabs.map(({ element }) => element), this.purse.element),
      this.name,
      this.detail,
      this.shelf,
      html('div', 'workshop__deal', this.deal.element, html('div', 'workshop__facts', this.traits, this.recipe)),
    )
  }

  open(slot: Slot, pilot: PilotState): void {
    this.pilot = pilot
    this.enter(slot)
    this.items.find(({ part }) => part === this.chosen)?.element.focus({ preventScroll: true })
  }

  /** Call after something was bought or mounted. */
  refresh(): void {
    const { pilot } = this
    if (!pilot) return
    this.purse.show(pilot.money)
    for (const item of this.items) {
      const standing = standingOf(pilot, item.part)
      const state = describe(item.part, standing)
      item.name.textContent = `${PART_TEXTS[item.part].name} ${WORKSHOP.rank(rankOf(pilot, item.part))}`.trim()
      item.state.replaceWith(state)
      item.state = state
      item.element.dataset.standing = standing
      item.element.setAttribute('aria-checked', String(item.part === this.chosen))
      // Tab reaches the shelf once, arrows walk along it.
      item.element.tabIndex = item.part === this.chosen ? 0 : -1
    }
    const { chosen } = this
    const mounted = pilot.fit[this.slot]
    const rank = rankOf(pilot, chosen)
    // The bars of the part on the ship show what it could become.
    const wanted = { part: chosen, rank: chosen === mounted && upgradeOf(pilot, chosen) ? rank + 1 : rank }
    this.name.textContent = PART_TEXTS[chosen].name
    this.detail.textContent = PART_TEXTS[chosen].detail
    for (const row of this.rows) row.show(wanted, { part: mounted, rank: rankOf(pilot, mounted) })
    this.recipe.replaceChildren(...createRecipe(pilot, chosen))
    this.deal.show(dealFor(pilot, chosen))
  }

  /** The big button always does the next sensible thing with the chosen part. */
  private settle(): void {
    const { pilot, chosen } = this
    if (!pilot) return
    if (standingOf(pilot, chosen) === 'mounted') this.actions.improve(chosen)
    else this.actions.acquire(chosen)
  }

  private enter(slot: Slot): void {
    const { pilot } = this
    if (!pilot) return
    this.slot = slot
    this.chosen = pilot.fit[slot]
    for (const tab of this.tabs) tab.element.setAttribute('aria-pressed', String(tab.slot === slot))
    this.items = partsFor(slot).map((part) => this.createItem(part))
    this.shelf.setAttribute('aria-label', SLOT_NAMES[slot])
    this.shelf.style.setProperty('--count', String(this.items.length))
    this.shelf.replaceChildren(...this.items.map(({ element }) => element))
    this.rows = TRAITS[slot].map((trait, i) => new TraitRow(trait, i))
    this.traits.replaceChildren(
      ...(this.rows.length > 0 ? this.rows.map(({ element }) => element) : [html('li', 'traits__note', WORKSHOP.onlyLooks)]),
    )
    this.refresh()
    this.actions.look(slot)
    this.actions.preview(this.chosen)
  }

  private createItem(part: PartId): ShelfItem {
    const name = html('span', 'shelf__name')
    const state = html('span', 'shelf__state')
    const element = html('button', 'shelf__part', createDial(part, this.pilot ? rankOf(this.pilot, part) : 1), name, state)
    element.type = 'button'
    element.setAttribute('role', 'radio')
    element.addEventListener('click', () => this.choose(part))
    return { part, element, name, state }
  }

  private choose(part: PartId): void {
    this.chosen = part
    this.actions.preview(part)
    this.refresh()
  }

  private walk(event: KeyboardEvent): void {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const { items } = this
    const now = items.findIndex(({ part }) => part === this.chosen)
    const { part, element } = items[(now + step + items.length) % items.length]
    this.choose(part)
    element.focus({ preventScroll: true })
  }
}
