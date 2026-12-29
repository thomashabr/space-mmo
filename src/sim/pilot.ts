import { MAX_LEVEL, ORE_PRICES } from './config.ts'
import { FACTORY_FIT, HULLS } from './parts.ts'
import { chaptersBefore, questOf } from './quests.ts'
import type { Cargo, Item, Loot, Materials, Ore, PilotState, Relic, Salvage, Stock } from './types.ts'

export const isRelic = (item: Loot): item is Relic => item === 'core' || item === 'spark'
export const isSalvage = (item: Loot): item is Salvage => item === 'scrap' || item === 'coil' || item === 'seed'

export const emptyCargo = (): Cargo => ({ iron: 0, ice: 0, glass: 0, crystal: 0, nectar: 0, pearl: 0, cobalt: 0, core: 0, spark: 0 })
export const emptyMaterials = (): Materials => ({ plating: 0, optics: 0, coolant: 0 })
export const emptyStock = (): Stock => ({ scrap: 0, coil: 0, seed: 0 })

export const createPilot = (): PilotState => ({
  faction: null,
  battles: {},
  xp: 0,
  money: 0,
  parts: [],
  fit: FACTORY_FIT,
  ranks: {},
  cargo: emptyCargo(),
  stock: emptyStock(),
  materials: emptyMaterials(),
  plans: [],
  deals: { hour: 0, taken: [] },
  chapter: 0,
  contract: null,
  tally: 0,
})

/** Somebody who can afford everything and has an open gate, to try things out without playing for them. */
export const createTycoon = (): PilotState => ({
  ...createPilot(),
  xp: xpAt(MAX_LEVEL),
  money: 5_000_000,
  stock: { scrap: 999, coil: 400, seed: 60 },
  materials: { plating: 2400, optics: 1200, coolant: 1200 },
  plans: ['thunder', 'saturn'],
  chapter: chaptersBefore('firebird'),
})

/** Pieces of ore on board. Relics travel in the captain's cabin. */
export const loadOf = (cargo: Cargo): number =>
  (Object.keys(cargo) as Item[]).reduce((sum, item) => sum + (isRelic(item) ? 0 : cargo[item]), 0)

/** Pieces of ore that fit into the ship. */
export const holdOf = ({ fit }: PilotState): number => HULLS[fit.hull].hold

const isOre = (item: Loot): item is Ore => item in ORE_PRICES

/** Whatever the current quest asks for always fits in, otherwise a hold full of something else would block the story. */
export function canCarry(pilot: PilotState, item: Loot): boolean {
  const goal = questOf(pilot)?.goal
  return !isOre(item) || loadOf(pilot.cargo) < holdOf(pilot) || (goal?.type === 'gather' && goal.item === item)
}

/** Experience needed to get from this level to the next one. The first ones come quickly, the last ones have to be earned. */
const stepAfter = (level: number): number => 200 + (level - 1) ** 2 * 75

/** Experience of a pilot who has just reached this level. */
export function xpAt(level: number): number {
  let xp = 0
  for (let reached = 1; reached < level; reached++) xp += stepAfter(reached)
  return xp
}

/** `share` is the way to the next level from 0 to 1. */
export function levelOf(xp: number): { level: number; share: number } {
  let level = 1
  let rest = xp
  while (level < MAX_LEVEL && rest >= stepAfter(level)) {
    rest -= stepAfter(level)
    level += 1
  }
  return { level, share: level === MAX_LEVEL ? 1 : rest / stepAfter(level) }
}
