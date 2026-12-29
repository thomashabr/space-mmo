import { DESK_NAMES, GOODS_NAMES, HUB_TEXTS } from '../../content/hub.ts'
import { thousands } from '../../content/strings.ts'
import { PART_TEXTS, WORKSHOP } from '../../content/workshop.ts'
import { type Goods, goodsCount, goodsSign } from '../../hud/loot-signs.ts'
import { html } from '../../hud/svg.ts'
import { type Craft, CRAFTABLE, craftOf, MATERIALS, planPriceOf, type Recipe, RECIPES, yieldOf } from '../../sim/craft.ts'
import { offerOf, SALVAGE } from '../../sim/parts.ts'
import { levelOf } from '../../sim/pilot.ts'
import { salesOf } from '../../sim/shop.ts'
import type { Material, PartId, PilotState, Salvage } from '../../sim/types.ts'
import { ActionButton, type ActionState, quietButton } from '../action-button.ts'
import { createDial } from '../part-dial.ts'
import { priceTag } from '../purse.ts'
import { choiceRow, type Desk, layDesk, markRow, walkList } from './desk.ts'

export interface FoundryActions {
  close: () => void
  preview: (part: PartId | null) => void
  refine: () => void
  build: (part: PartId) => void
  buyPlan: (part: PartId) => void
}

const TEXTS = HUB_TEXTS.foundry
const INGREDIENTS: readonly (Material | Salvage)[] = [...MATERIALS, ...SALVAGE]

const recipeOf = (part: PartId): Recipe => {
  const recipe = RECIPES[part]
  if (!recipe) throw new Error(`There is no recipe for ${part}.`)
  return recipe
}

const has = (pilot: PilotState, item: Material | Salvage): number => (item in pilot.materials ? pilot.materials[item as Material] : pilot.stock[item as Salvage])

/** How much of a recipe is there, all ingredients counted alike. */
function shareOf(pilot: PilotState, part: PartId): number {
  const recipe = recipeOf(part)
  const shares = [...INGREDIENTS.filter((item) => recipe[item] > 0).map((item) => has(pilot, item) / recipe[item]), pilot.money / recipe.fee]
  return shares.reduce((sum, share) => sum + Math.min(1, share), 0) / shares.length
}

/** Where ore becomes material and material becomes a ship. */
export class Foundry implements Desk {
  readonly element: HTMLElement
  private readonly actions: FoundryActions
  private readonly stock = html('div', 'figures')
  private readonly refine: HTMLButtonElement
  private readonly yields = html('p', 'melt__yield')
  private readonly name = html('h3', 'pick__name')
  private readonly note = html('p', 'pick__detail')
  private readonly recipe = html('dl', 'ingredients')
  private readonly build = new ActionButton(() => this.settle())
  private readonly items: { part: PartId; element: HTMLButtonElement; state: HTMLElement }[]
  private pilot: PilotState | null = null
  private chosen: PartId = CRAFTABLE[0]

  constructor(actions: FoundryActions) {
    this.actions = actions
    this.refine = quietButton(TEXTS.refine, actions.refine)
    this.items = CRAFTABLE.map((part) => {
      const state = html('span', 'row__state')
      const element = choiceRow('row--part', () => this.choose(part), createDial(part), html('span', 'row__name', PART_TEXTS[part].name), state)
      return { part, element, state }
    })
    const list = html('div', 'rows', ...this.items.map(({ element }) => element))
    list.setAttribute('aria-label', DESK_NAMES.foundry)
    walkList(list)
    this.element = layDesk({
      id: 'foundry',
      onClose: actions.close,
      list: [html('p', 'room__detail', TEXTS.detail), this.stock, html('div', 'melt', this.yields, this.refine), list],
      details: [this.name, this.recipe, this.note],
      button: this.build.element,
    }).element
  }

  open(pilot: PilotState): void {
    this.pilot = pilot
    this.chosen = CRAFTABLE.find((part) => craftOf(pilot, part) === 'ready') ?? CRAFTABLE.find((part) => craftOf(pilot, part) === 'lacking') ?? CRAFTABLE[0]
    this.refresh()
  }

  refresh(): void {
    const { pilot, chosen } = this
    if (!pilot) return
    this.stock.replaceChildren(...MATERIALS.map((one) => html('div', 'figure', html('b', 'figure__value', thousands(pilot.materials[one])), html('span', 'figure__label', goodsSign(one), GOODS_NAMES[one]))))
    const ore = salesOf(pilot)
    const yields = yieldOf(ore)
    this.refine.disabled = ore.length === 0
    this.yields.replaceChildren(...(ore.length > 0 ? MATERIALS.filter((one) => yields[one] > 0).map((one) => goodsCount(one, `+${thousands(yields[one])}`)) : [TEXTS.nothing]))
    for (const { part, element, state } of this.items) {
      const craft = craftOf(pilot, part)
      element.dataset.standing = craft === 'ready' ? 'affordable' : craft
      state.textContent = this.describe(pilot, part, craft)
      markRow(element, part === chosen)
    }
    this.showRecipe(pilot, chosen)
  }

  private describe(pilot: PilotState, part: PartId, craft: Craft): string {
    switch (craft) {
      case 'owned':
        return WORKSHOP.owned
      case 'locked':
        return WORKSHOP.level(offerOf(part).level)
      case 'no plan':
        return TEXTS.noPlan
      case 'lacking':
        return TEXTS.share(Math.floor(shareOf(pilot, part) * 100))
      case 'ready':
        return TEXTS.ready
    }
  }

  private showRecipe(pilot: PilotState, part: PartId): void {
    const recipe = recipeOf(part)
    const craft = craftOf(pilot, part)
    this.name.textContent = `${PART_TEXTS[part].name} ${WORKSHOP.rank(2)}`
    this.recipe.replaceChildren(
      ...INGREDIENTS.filter((item) => recipe[item] > 0).map((item) => ingredient(item, has(pilot, item), recipe[item])),
    )
    this.note.textContent = craft === 'no plan' ? TEXTS.planHint : ''
    this.build.show(this.dealFor(pilot, part, craft))
  }

  private dealFor(pilot: PilotState, part: PartId, craft: Craft): ActionState {
    const { fee } = recipeOf(part)
    switch (craft) {
      case 'owned':
        return { label: WORKSHOP.owned, progress: 0 }
      case 'locked': {
        const { level } = offerOf(part)
        return { label: WORKSHOP.fromLevel, value: String(level), progress: levelOf(pilot.xp).level / level }
      }
      case 'no plan': {
        const price = planPriceOf(part)
        return { label: TEXTS.buyPlan, value: priceTag(price), progress: pilot.money >= price ? undefined : pilot.money / price }
      }
      case 'lacking':
        return { label: TEXTS.missing, value: priceTag(fee), progress: shareOf(pilot, part) }
      case 'ready':
        return { label: TEXTS.build, value: priceTag(fee) }
    }
  }

  private choose(part: PartId): void {
    this.chosen = part
    this.actions.preview(part)
    this.refresh()
  }

  private settle(): void {
    if (!this.pilot) return
    if (craftOf(this.pilot, this.chosen) === 'ready') this.actions.build(this.chosen)
    else this.actions.buyPlan(this.chosen)
  }
}

function ingredient(item: Goods, have: number, need: number): HTMLElement {
  const count = html('dd', have < need ? 'is-short' : '', html('b', '', thousands(have)), ` / ${thousands(need)}`)
  return html('div', 'ingredient', html('dt', '', goodsSign(item), GOODS_NAMES[item]), count)
}
