// The foundry: ore becomes material, and material becomes parts. A blueprint is needed
// for each of them. Captains of pirates carry some, the others are for sale.

import { offerOf, SALVAGE, slotOf } from './parts.ts'
import { levelOf } from './pilot.ts'
import { random } from './random.ts'
import { ORES, owns, salesOf } from './shop.ts'
import type { Material, Materials, Ore, PartId, PilotState, Sale, Stock, World } from './types.ts'

export const MATERIALS: readonly Material[] = ['plating', 'optics', 'coolant']

/** What comes out of a single piece. The farther away an ore is found, the more. */
export const REFINING: Record<Ore, { material: Material; amount: number }> = {
  iron: { material: 'plating', amount: 1 },
  cobalt: { material: 'plating', amount: 6 },
  glass: { material: 'optics', amount: 2 },
  crystal: { material: 'optics', amount: 3 },
  ice: { material: 'coolant', amount: 1 },
  nectar: { material: 'coolant', amount: 3 },
  pearl: { material: 'coolant', amount: 4 },
}

export interface Recipe extends Materials, Stock {
  /** Carats for the people at the furnace. */
  fee: number
}

/** All of it together is worth about half of what the finished part costs. Ships come first, because everybody dreams of one. */
export const RECIPES: Partial<Record<PartId, Recipe>> = {
  saturn: { plating: 130, optics: 50, coolant: 60, scrap: 50, coil: 14, seed: 1, fee: 8000 },
  obelisk: { plating: 480, optics: 160, coolant: 200, scrap: 140, coil: 40, seed: 5, fee: 32_000 },
  kraken: { plating: 1600, optics: 800, coolant: 800, scrap: 480, coil: 160, seed: 24, fee: 180_000 },
  cloudburst: { plating: 14, optics: 4, coolant: 0, scrap: 6, coil: 0, seed: 0, fee: 400 },
  thunder: { plating: 36, optics: 10, coolant: 12, scrap: 14, coil: 2, seed: 0, fee: 1500 },
  lightning: { plating: 40, optics: 80, coolant: 30, scrap: 24, coil: 8, seed: 1, fee: 4000 },
  whirlwind: { plating: 12, optics: 4, coolant: 18, scrap: 8, coil: 1, seed: 0, fee: 800 },
  monsoon: { plating: 24, optics: 14, coolant: 40, scrap: 16, coil: 4, seed: 0, fee: 2000 },
  mistral: { plating: 50, optics: 30, coolant: 90, scrap: 26, coil: 10, seed: 1, fee: 5000 },
}

export const CRAFTABLE = Object.keys(RECIPES) as PartId[]

/** The furnace works more carefully than any factory, so whatever it makes is one rank better. */
export const CRAFTED_RANK = 2

const PLAN_SHARE = 0.15
export const planPriceOf = (part: PartId): number => Math.round((offerOf(part).price * PLAN_SHARE) / 50) * 50

/** Melts everything the pilot can spare, or only one kind of ore, and says what came out. */
export function refine(pilot: PilotState, only?: Ore): Materials {
  const yields = yieldOf(sparedOre(pilot, only))
  for (const { item, amount } of sparedOre(pilot, only)) pilot.cargo[item] -= amount
  for (const material of MATERIALS) pilot.materials[material] += yields[material]
  return yields
}

const sparedOre = (pilot: PilotState, only?: Ore): Sale[] => salesOf(pilot).filter(({ item }) => !only || item === only)

export function yieldOf(ore: readonly Sale[]): Materials {
  const yields: Materials = { plating: 0, optics: 0, coolant: 0 }
  for (const { item, amount } of ore) yields[REFINING[item].material] += REFINING[item].amount * amount
  return yields
}

/** Ore a material can be made of, the most common first. */
export const sourcesOf = (material: Material): Ore[] => ORES.filter((ore) => REFINING[ore].material === material)

/** What keeps a pilot from building a part, in the order in which it has to be solved. */
export type Craft = 'owned' | 'locked' | 'no plan' | 'lacking' | 'ready'

export function craftOf(pilot: PilotState, part: PartId): Craft {
  const recipe = RECIPES[part]
  if (!recipe) throw new Error(`Nobody can build ${part}.`)
  if (owns(pilot, part)) return 'owned'
  if (levelOf(pilot.xp).level < offerOf(part).level) return 'locked'
  if (!pilot.plans.includes(part)) return 'no plan'
  return hasAll(pilot, recipe) ? 'ready' : 'lacking'
}

const hasAll = (pilot: PilotState, recipe: Recipe): boolean =>
  pilot.money >= recipe.fee && MATERIALS.every((one) => pilot.materials[one] >= recipe[one]) && SALVAGE.every((one) => pilot.stock[one] >= recipe[one])

/** Does nothing unless everything is there. */
export function craft(pilot: PilotState, part: PartId): boolean {
  const recipe = RECIPES[part]
  if (!recipe || craftOf(pilot, part) !== 'ready') return false
  pilot.money -= recipe.fee
  for (const one of MATERIALS) pilot.materials[one] -= recipe[one]
  for (const one of SALVAGE) pilot.stock[one] -= recipe[one]
  pilot.parts.push(part)
  pilot.ranks = { ...pilot.ranks, [part]: CRAFTED_RANK }
  pilot.fit = { ...pilot.fit, [slotOf(part)]: part }
  return true
}

export function buyPlan(pilot: PilotState, part: PartId): boolean {
  const price = planPriceOf(part)
  if (!RECIPES[part] || pilot.plans.includes(part) || owns(pilot, part) || pilot.money < price) return false
  pilot.money -= price
  pilot.plans.push(part)
  return true
}

/** Pilots only find what they can use soon. */
const FORESIGHT = 4

/** A blueprint that is new to the pilot, null once there is nothing left to learn at this level. */
export function findPlan(world: World, pilot: PilotState): PartId | null {
  const { level } = levelOf(pilot.xp)
  const fresh = CRAFTABLE.filter((part) => !owns(pilot, part) && !pilot.plans.includes(part) && offerOf(part).level <= level + FORESIGHT)
  return fresh.length > 0 ? fresh[Math.floor(random(world) * fresh.length)] : null
}
