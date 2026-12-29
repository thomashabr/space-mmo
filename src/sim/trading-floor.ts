// The trading floor: captains who want to get rid of something and need something else.
// The offers change with every hour on the clock and are the same for everybody. As long
// as there is no server, these captains are made up, but a deal already looks the same.

import { ORE_PRICES } from './config.ts'
import { MATERIALS } from './craft.ts'
import { SALVAGE } from './parts.ts'
import { ORES, salesOf } from './shop.ts'
import type { Material, Ore, PilotState, Salvage } from './types.ts'

export type Goods = Ore | Salvage | Material | 'carats'

export interface Lot {
  goods: Goods
  amount: number
}

export interface Deal {
  id: number
  /** Decides who it is, see src/content/hub.ts. */
  captain: number
  gives: Lot
  wants: Lot
  /** How much better than usual this is for the pilot, 0.1 is ten percent. */
  gain: number
}

/** What a piece is worth among captains, in carats. */
const WORTH: Record<Goods, number> = { ...ORE_PRICES, plating: 32, optics: 42, coolant: 44, scrap: 60, coil: 420, seed: 3600, carats: 1 }

const DEALS = 8
/** Carats a deal is about. */
const VOLUME = [900, 9000] as const
const GAINS = [-0.12, 0.45] as const

const isOre = (goods: Goods): goods is Ore => goods in ORE_PRICES
const isMaterial = (goods: Goods): goods is Material => (MATERIALS as readonly Goods[]).includes(goods)
const isSalvage = (goods: Goods): goods is Salvage => (SALVAGE as readonly Goods[]).includes(goods)

/** The same numbers for the same hour on every device. */
function dice(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Round numbers, the way people name them. */
const tidy = (amount: number): number => (amount < 20 ? Math.max(1, Math.round(amount)) : amount < 200 ? Math.round(amount / 5) * 5 : Math.round(amount / 50) * 50)

/** `hour` counts from the beginning of time, see src/sim/war.ts. */
export function dealsAt(hour: number): Deal[] {
  const roll = dice(hour + 1)
  const pick = <T>(list: readonly T[]): T => list[Math.floor(roll() * list.length)]
  return Array.from({ length: DEALS }, (_, id) => {
    // A third buys ore, a third sells something the foundry needs, the rest swaps one for the other.
    const wanted: Goods = id % 3 === 1 ? 'carats' : pick(ORES)
    // Nobody swaps a star seed for a hold full of iron.
    const given: Goods = id % 3 === 0 ? 'carats' : pick<Goods>(id % 3 === 1 ? [...MATERIALS, ...SALVAGE] : [...MATERIALS, 'scrap'])
    const volume = Math.max(VOLUME[0] + roll() ** 2 * (VOLUME[1] - VOLUME[0]), WORTH[given])
    const gives = { goods: given, amount: tidy(volume / WORTH[given]) }
    const value = gives.amount * WORTH[given]
    // Nobody has a hold for more than this.
    const most = isOre(wanted) ? 40 : Infinity
    const wants = { goods: wanted, amount: Math.min(most, tidy(value / (1 + GAINS[0] + roll() * (GAINS[1] - GAINS[0])) / WORTH[wanted])) }
    if (wants.amount === most) gives.amount = tidy((most * WORTH[wanted] * (1 + roll() * GAINS[1])) / WORTH[given])
    return { id, captain: Math.floor(roll() * 1000), gives, wants, gain: (gives.amount * WORTH[given]) / (wants.amount * WORTH[wanted]) - 1 }
  })
}

/** Ore the current quest asks for is not on offer. */
export function amountOf(pilot: PilotState, goods: Goods): number {
  if (goods === 'carats') return pilot.money
  if (isMaterial(goods)) return pilot.materials[goods]
  if (isSalvage(goods)) return pilot.stock[goods]
  return salesOf(pilot).find(({ item }) => item === goods)?.amount ?? 0
}

function hand(pilot: PilotState, goods: Goods, amount: number): void {
  if (goods === 'carats') pilot.money += amount
  else if (isMaterial(goods)) pilot.materials[goods] += amount
  else if (isSalvage(goods)) pilot.stock[goods] += amount
  else pilot.cargo[goods] += amount
}

export const isTaken = ({ deals }: PilotState, { id }: Deal, hour: number): boolean => deals.hour === hour && deals.taken.includes(id)

export const canTake = (pilot: PilotState, deal: Deal, hour: number): boolean => !isTaken(pilot, deal, hour) && amountOf(pilot, deal.wants.goods) >= deal.wants.amount

/** Swaps one for the other. Every deal is there once. */
export function take(pilot: PilotState, id: number, hour: number): boolean {
  const deal = dealsAt(hour).find((one) => one.id === id)
  if (!deal || !canTake(pilot, deal, hour)) return false
  hand(pilot, deal.wants.goods, -deal.wants.amount)
  hand(pilot, deal.gives.goods, deal.gives.amount)
  pilot.deals = { hour, taken: pilot.deals.hour === hour ? [...pilot.deals.taken, id] : [id] }
  return true
}
