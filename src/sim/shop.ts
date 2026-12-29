// Buying, mounting, improving and selling. Everything happens to the record of the
// pilot, so one day the server can make the same decisions.

import { ORE_PRICES } from './config.ts'
import { FACTORY_FIT, offerOf, PART_IDS, SALVAGE, slotOf, type Upgrade, upgradeFrom } from './parts.ts'
import { levelOf } from './pilot.ts'
import { questOf } from './quests.ts'
import type { Fit, Ore, PartId, PilotState, Prices, Ranks, Sale } from './types.ts'

/** What stands between a pilot and a part. A trophy cannot be bought at all. */
export type Standing = 'mounted' | 'owned' | 'affordable' | 'expensive' | 'locked' | 'trophy'

export const owns = (pilot: PilotState, part: PartId): boolean => pilot.parts.includes(part) || part === FACTORY_FIT[slotOf(part)]

export function standingOf(pilot: PilotState, part: PartId): Standing {
  if (pilot.fit[slotOf(part)] === part) return 'mounted'
  if (owns(pilot, part)) return 'owned'
  const { price, level, trophy } = offerOf(part)
  if (trophy) return 'trophy'
  if (levelOf(pilot.xp).level < level) return 'locked'
  return pilot.money >= price ? 'affordable' : 'expensive'
}

/** Everything but paint that the pilot can buy right now, the most valuable first. */
export const offersFor = (pilot: PilotState): PartId[] =>
  PART_IDS.filter((part) => slotOf(part) !== 'coat' && standingOf(pilot, part) === 'affordable').toSorted((a, b) => offerOf(b).price - offerOf(a).price)

/** Mounts a part, and buys it first if need be. Does nothing when the pilot cannot have it. */
export function acquire(pilot: PilotState, part: PartId): void {
  const standing = standingOf(pilot, part)
  if (standing !== 'owned' && standing !== 'affordable') return
  if (standing === 'affordable') {
    pilot.money -= offerOf(part).price
    pilot.parts.push(part)
  }
  pilot.fit = { ...pilot.fit, [slotOf(part)]: part }
}

/** Hands over a part that was not bought and puts it on the ship. */
export function award(pilot: PilotState, part: PartId): void {
  if (!owns(pilot, part)) pilot.parts.push(part)
  pilot.fit = { ...pilot.fit, [slotOf(part)]: part }
}

export const rankOf = (pilot: PilotState, part: PartId): number => pilot.ranks[part] ?? 1

/** Ranks of what is mounted, or of what a pilot tries on. */
export const ranksOf = (pilot: PilotState, { hull, gun, engine }: Fit = pilot.fit): Ranks => ({
  hull: rankOf(pilot, hull),
  gun: rankOf(pilot, gun),
  engine: rankOf(pilot, engine),
})

/** What it takes to make a part better. Null for paint, for parts of others and once a part is perfect. */
export const upgradeOf = (pilot: PilotState, part: PartId): Upgrade | null =>
  owns(pilot, part) && slotOf(part) !== 'coat' ? upgradeFrom(rankOf(pilot, part)) : null

export const canPay = (pilot: PilotState, upgrade: Upgrade): boolean =>
  pilot.money >= upgrade.price && SALVAGE.every((item) => pilot.stock[item] >= upgrade[item])

/** Does nothing when the pilot cannot pay for it. */
export function improve(pilot: PilotState, part: PartId): void {
  const upgrade = upgradeOf(pilot, part)
  if (!upgrade || !canPay(pilot, upgrade)) return
  pilot.money -= upgrade.price
  for (const item of SALVAGE) pilot.stock[item] -= upgrade[item]
  pilot.ranks = { ...pilot.ranks, [part]: rankOf(pilot, part) + 1 }
}

export const ORES = Object.keys(ORE_PRICES) as Ore[]

/** Ore the market takes. Whatever the current quest asks for stays on board. */
export function salesOf(pilot: PilotState): Sale[] {
  const goal = questOf(pilot)?.goal
  return ORES.map((item) => {
    const reserved = goal?.type === 'gather' && goal.item === item ? goal.amount : 0
    return { item, amount: Math.max(0, pilot.cargo[item] - reserved) }
  }).filter(({ amount }) => amount > 0)
}

export const valueOf = (sales: readonly Sale[], prices: Prices = ORE_PRICES): number => sales.reduce((sum, { item, amount }) => sum + amount * prices[item], 0)

/** Sells everything the pilot can spare, or only one kind of ore, and says for how much. */
export function sellCargo(pilot: PilotState, prices: Prices = ORE_PRICES, only?: Ore): number {
  const sales = salesOf(pilot).filter(({ item }) => !only || item === only)
  const money = valueOf(sales, prices)
  pilot.money += money
  for (const { item, amount } of sales) pilot.cargo[item] -= amount
  return money
}
