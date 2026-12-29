import { DESK_NAMES, type DeskId } from '../../content/hub.ts'
import { thousands } from '../../content/strings.ts'
import { PART_TEXTS, WORKSHOP } from '../../content/workshop.ts'
import { goodsCount } from '../../hud/loot-signs.ts'
import { html } from '../../hud/svg.ts'
import { offerOf, partsFor, SALVAGE, slotOf } from '../../sim/parts.ts'
import { levelOf } from '../../sim/pilot.ts'
import { canPay, rankOf, type Standing, standingOf, upgradeOf } from '../../sim/shop.ts'
import type { PartId, PilotState, Slot } from '../../sim/types.ts'
import { ActionButton, type ActionState } from '../action-button.ts'
import { createDial } from '../part-dial.ts'
import { shareOf, type Trait, TRAITS } from '../part-traits.ts'
import { priceTag } from '../purse.ts'
import { choiceRow, type Desk, layDesk, markRow, walkList } from './desk.ts'

export interface PartsActions {
  close: () => void
  /** Puts a part on the ship just to see it. */
  preview: (part: PartId) => void
  /** Mounts a part and buys it first if need be. */
  acquire: (part: PartId) => void
  improve: (part: PartId) => void
}

/** At the end of a row: what it takes to have the part. */
function describe(part: PartId, standing: Standing): Node | string {
  const { price, level } = offerOf(part)
  switch (standing) {
    case 'mounted':
      return WORKSHOP.onShip
    case 'owned':
      return WORKSHOP.owned
    case 'locked':
      return WORKSHOP.level(level)
    case 'trophy':
      return WORKSHOP.toWin
    default:
      return priceTag(price)
  }
}

/** How much of what an upgrade takes is there, as the share of whatever is missing most. */
function readinessOf(pilot: PilotState, part: PartId): number {
  const upgrade = upgradeOf(pilot, part)
  if (!upgrade) return 1
  return Math.min(pilot.money / upgrade.price, ...SALVAGE.map((item) => (upgrade[item] > 0 ? pilot.stock[item] / upgrade[item] : 1)))
}

/** A mounted part is not the end of it. Salvage makes it better. */
function improvementFor(pilot: PilotState, part: PartId): ActionState {
  const upgrade = upgradeOf(pilot, part)
  if (!upgrade) return { label: rankOf(pilot, part) > 1 ? WORKSHOP.perfect : WORKSHOP.mounted, progress: 0 }
  const label = `${WORKSHOP.improve} ${WORKSHOP.rank(rankOf(pilot, part) + 1)}`
  return { label, value: priceTag(upgrade.price), progress: canPay(pilot, upgrade) ? undefined : readinessOf(pilot, part) }
}

const isShort = (have: number, need: number): string => (have < need ? 'is-short' : '')

/** What the next rank takes and how much of it there is. */
function createRecipe(pilot: PilotState, part: PartId): HTMLElement[] {
  const upgrade = upgradeOf(pilot, part)
  if (!upgrade || pilot.fit[slotOf(part)] !== part) return []
  const goods = SALVAGE.filter((item) => upgrade[item] > 0).map((item) =>
    goodsCount(item, `${thousands(pilot.stock[item])}\u2009/\u2009${upgrade[item]}`, isShort(pilot.stock[item], upgrade[item])),
  )
  return [html('span', 'recipe__label', WORKSHOP.recipe), ...goods]
}

/** What the big button says and how much is still missing. */
function dealFor(pilot: PilotState, part: PartId): ActionState {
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

  constructor(trait: Trait) {
    this.trait = trait
    this.element = html('li', 'trait', html('span', 'trait__name', WORKSHOP.traits[trait]), this.bar, this.change)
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

interface Item {
  part: PartId
  element: HTMLButtonElement
  name: HTMLElement
  state: HTMLElement
}

const isSlot = (id: DeskId): id is Slot => id === 'hull' || id === 'gun' || id === 'engine' || id === 'coat'

/** Where ships, guns, engines and coats of paint are tried on, bought, mounted and improved. */
export class PartsDesk implements Desk {
  readonly element: HTMLElement
  private readonly title: HTMLElement
  private readonly actions: PartsActions
  private readonly list = html('div', 'rows')
  private readonly name = html('h3', 'pick__name')
  private readonly detail = html('p', 'pick__detail')
  private readonly traits = html('ul', 'traits')
  private readonly recipe = html('p', 'recipe')
  private readonly deal = new ActionButton(() => this.settle())
  private pilot: PilotState | null = null
  private slot: Slot = 'gun'
  private chosen: PartId = 'hail'
  private items: Item[] = []
  private rows: TraitRow[] = []

  constructor(actions: PartsActions) {
    this.actions = actions
    walkList(this.list)
    const { element, title } = layDesk({
      id: 'gun',
      onClose: actions.close,
      list: [this.list],
      details: [this.name, this.detail, this.traits, this.recipe],
      button: this.deal.element,
    })
    this.element = element
    this.title = title
  }

  open(pilot: PilotState, id: DeskId): void {
    if (!isSlot(id)) return
    this.pilot = pilot
    this.slot = id
    this.chosen = pilot.fit[id]
    this.title.textContent = DESK_NAMES[id]
    this.list.setAttribute('aria-label', DESK_NAMES[id])
    this.items = partsFor(id).map((part) => this.createItem(part, rankOf(pilot, part)))
    this.list.replaceChildren(...this.items.map(({ element }) => element))
    this.rows = TRAITS[id].map((trait) => new TraitRow(trait))
    this.traits.replaceChildren(...this.rows.map(({ element }) => element))
    this.refresh()
    this.actions.preview(this.chosen)
  }

  refresh(): void {
    const { pilot, chosen } = this
    if (!pilot) return
    for (const { part, element, name, state } of this.items) {
      const standing = standingOf(pilot, part)
      name.textContent = `${PART_TEXTS[part].name} ${WORKSHOP.rank(rankOf(pilot, part))}`.trim()
      state.replaceChildren(describe(part, standing))
      element.dataset.standing = standing
      markRow(element, part === chosen)
    }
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

  private createItem(part: PartId, rank: number): Item {
    const name = html('span', 'row__name')
    const state = html('span', 'row__state')
    const element = choiceRow('row--part', () => this.choose(part), createDial(part, rank), name, state)
    return { part, element, name, state }
  }

  private choose(part: PartId): void {
    this.chosen = part
    this.actions.preview(part)
    this.refresh()
  }
}
