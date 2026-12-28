import { SHIP_NAMES, TEXT, thousands } from '../content/strings.ts'
import { SIDES } from '../content/war.ts'
import { PART_TEXTS, SLOT_NAMES, WORKSHOP } from '../content/workshop.ts'
import { goodsCount } from '../hud/loot-signs.ts'
import { moneySign } from '../hud/money-sign.ts'
import { html } from '../hud/svg.ts'
import { partsFor, SALVAGE, SLOTS } from '../sim/parts.ts'
import { levelOf } from '../sim/pilot.ts'
import { canPay, rankOf, salesOf, standingOf, upgradeOf, valueOf } from '../sim/shop.ts'
import type { PartId, PilotState, Slot } from '../sim/types.ts'
import { createDial } from './part-dial.ts'
import { priceTag, Purse } from './purse.ts'
import { RoundButton } from './round-button.ts'
import { sideMark } from './side-mark.ts'
import { Workshop } from './workshop.ts'

function keyLegend(): HTMLElement {
  const list = html('dl', 'keys')
  list.setAttribute('aria-label', TEXT.hangar.controlsTitle)
  for (const [key, action] of TEXT.keys) list.append(html('div', 'keys__row', html('dt', '', key), html('dd', '', action)))
  return list
}

function textButton(className: string, words: string, onPress: () => void): HTMLButtonElement {
  const button = html('button', `text-button ${className}`, words)
  button.type = 'button'
  button.addEventListener('click', onPress)
  return button
}

export interface HangarActions {
  launch: () => void
  /** Throws all progress away. */
  restart: () => void
  /** Moves the camera to the parts of one slot, or back to the whole ship. */
  look: (slot: Slot | null) => void
  /** Puts a part on the ship just to see it, or null for what is really mounted. */
  preview: (part: PartId | null) => void
  acquire: (part: PartId) => void
  improve: (part: PartId) => void
  sellCargo: () => void
  /** Lets the pilot choose the other side. */
  changeSide: () => void
}

/** The ship at home: where every flight begins and where parts are changed. */
export class Hangar {
  readonly element: HTMLElement
  /** The free area where the ship can be turned by dragging. */
  readonly stage = html('div', 'hangar__stage')
  private readonly home: HTMLElement
  private readonly actions: HangarActions
  private readonly side: HTMLButtonElement
  private readonly name = html('h1', 'hangar__name')
  private readonly role = html('p', 'hangar__role')
  private readonly purse = new Purse()
  private readonly stock = html('p', 'hangar__stock')
  private readonly sell: HTMLButtonElement
  private readonly slots: { slot: Slot; element: HTMLButtonElement }[]
  private readonly restart: HTMLButtonElement
  private readonly workshop: Workshop
  private pilot: PilotState | null = null
  /** Nobody should lose their progress by a slip, so the button asks once more. */
  private isSure = false
  private openedFrom: HTMLElement | null = null

  constructor(actions: HangarActions) {
    this.actions = actions
    this.sell = textButton('hangar__sell', '', actions.sellCargo)
    this.side = html('button', 'hangar__maker')
    this.side.type = 'button'
    this.side.title = TEXT.hangar.changeSide
    this.side.addEventListener('click', actions.changeSide)
    this.restart = textButton('hangar__restart', TEXT.hangar.restart, () => {
      if (this.isSure) actions.restart()
      else this.askAgain(true)
    })
    this.restart.addEventListener('blur', () => this.askAgain(false))
    this.slots = SLOTS.map((slot) => {
      const element = html('button', 'fit__slot')
      element.type = 'button'
      element.addEventListener('click', () => this.openWorkshop(slot, element))
      return { slot, element }
    })
    this.workshop = new Workshop({ ...actions, close: () => this.closeWorkshop() })
    const launch = new RoundButton(actions.launch)
    launch.show({ label: TEXT.hangar.start })
    this.home = html(
      'div',
      'hangar__card hangar__home',
      this.side,
      this.name,
      html('div', 'hangar__facts', this.role, this.purse.element, this.stock, this.sell),
      html('div', 'fit', ...this.slots.map(({ element }) => element)),
      html('div', 'hangar__actions', launch.element, keyLegend()),
      html(
        'div',
        'hangar__turn',
        html('p', 'hangar__hint', html('i', 'phone-icon'), TEXT.hangar.rotate),
        textButton('hangar__portrait', TEXT.hangar.startPortrait, actions.launch),
      ),
      this.restart,
    )
    this.element = html('section', 'hangar', this.stage, this.home, this.workshop.element)
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.isWorkshopOpen) this.closeWorkshop()
    })
  }

  get isWorkshopOpen(): boolean {
    return this.openedFrom !== null
  }

  /** On a tall screen the text stands below the ship. This is the share of the height that is left above it. */
  get headroom(): number {
    const card = this.isWorkshopOpen ? this.workshop.element : this.home
    return (card.firstElementChild?.getBoundingClientRect().top ?? 0) / window.innerHeight
  }

  /** Call whenever the pilot comes home. */
  show(pilot: PilotState, hasProgress: boolean): void {
    this.pilot = pilot
    this.restart.hidden = !hasProgress
    this.askAgain(false)
    this.setWorkshop(null)
    this.refresh()
  }

  /** Call after money or parts have changed. */
  refresh(): void {
    const { pilot } = this
    if (!pilot) return
    const { hull } = pilot.fit
    this.side.hidden = pilot.faction === null
    if (pilot.faction) this.side.replaceChildren(sideMark(pilot.faction), SIDES[pilot.faction].name, html('span', 'hangar__change', TEXT.hangar.changeSide))
    this.name.textContent = SHIP_NAMES[hull]
    this.name.style.setProperty('--letters', String(SHIP_NAMES[hull].length))
    this.role.textContent = TEXT.hangar.role(TEXT.hangar.roles[hull], levelOf(pilot.xp).level)
    this.purse.show(pilot.money)
    this.stock.replaceChildren(...SALVAGE.filter((item) => pilot.stock[item] > 0).map((item) => goodsCount(item, thousands(pilot.stock[item]))))
    const sales = salesOf(pilot)
    this.sell.hidden = sales.length === 0
    this.sell.replaceChildren(WORKSHOP.sellCargo, priceTag(valueOf(sales)))
    for (const { slot, element } of this.slots) {
      const part = pilot.fit[slot]
      const rank = rankOf(pilot, part)
      const upgrade = upgradeOf(pilot, part)
      const isTempting = (upgrade && canPay(pilot, upgrade)) || partsFor(slot).some((other) => standingOf(pilot, other) === 'affordable')
      element.replaceChildren(
        createDial(part, rank),
        html('span', 'fit__label', SLOT_NAMES[slot]),
        html('b', 'fit__name', `${PART_TEXTS[part].name} ${WORKSHOP.rank(rank)}`.trim()),
        ...(isTempting ? [html('i', 'fit__offer', moneySign())] : []),
      )
    }
    if (this.isWorkshopOpen) this.workshop.refresh()
  }

  private openWorkshop(slot: Slot, button: HTMLElement): void {
    if (!this.pilot) return
    this.setWorkshop(button)
    this.workshop.open(slot, this.pilot)
  }

  private closeWorkshop(): void {
    const button = this.openedFrom
    this.setWorkshop(null)
    this.actions.look(null)
    this.actions.preview(null)
    button?.focus({ preventScroll: true })
  }

  private setWorkshop(openedFrom: HTMLElement | null): void {
    this.openedFrom = openedFrom
    this.element.classList.toggle('is-workshop', this.isWorkshopOpen)
  }

  private askAgain(isSure: boolean): void {
    this.isSure = isSure
    this.restart.textContent = isSure ? TEXT.hangar.restartConfirm : TEXT.hangar.restart
  }
}
