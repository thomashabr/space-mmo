import { PLACES, SYSTEM_IDS } from './sim/atlas.ts'
import { MAX_LEVEL } from './sim/config.ts'
import { MATERIALS, RECIPES } from './sim/craft.ts'
import { FACTORY_FIT, MAX_RANK, PART_IDS, SALVAGE, slotOf } from './sim/parts.ts'
import { createPilot, createTycoon, emptyCargo, emptyMaterials, emptyStock, xpAt } from './sim/pilot.ts'
import { STORY } from './sim/quests.ts'
import { acquire, owns } from './sim/shop.ts'
import type { Cargo, Faction, Goal, Item, Materials, PartId, PilotState, Quest, Stock } from './sim/types.ts'
import { FACTIONS } from './sim/war.ts'

// What a pilot has achieved, kept in the browser. One day it moves to a server,
// until then anybody can edit it, so nothing in it may ever break the game.

type Raw = Record<string, unknown>

/** The first versions spoke Czech and so do records from those days. */
const FORMER_NAMES: Record<string, PartId> = {
  kroupy: 'hail',
  prutrz: 'cloudburst',
  hrom: 'thunder',
  blesk: 'lightning',
  pasat: 'tradewind',
  vir: 'whirlwind',
  monzun: 'monsoon',
  lednacek: 'kingfisher',
  pulnoc: 'midnight',
  cibulak: 'blueonion',
  zlato: 'gold',
}

const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null
const count = (value: unknown, limit = 1e9): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(limit, Math.max(0, Math.floor(value))) : 0)
const isPlace = (value: unknown): value is Goal['place'] => typeof value === 'string' && value in PLACES

function readCargo(raw: unknown): Cargo {
  const cargo = emptyCargo()
  if (isRaw(raw)) for (const item of Object.keys(cargo) as Item[]) cargo[item] = count(raw[item], 999)
  return cargo
}

function readStock(raw: unknown): Stock {
  const stock = emptyStock()
  if (isRaw(raw)) for (const item of SALVAGE) stock[item] = count(raw[item], 99_999)
  return stock
}

function readMaterials(raw: unknown): Materials {
  const materials = emptyMaterials()
  if (isRaw(raw)) for (const material of MATERIALS) materials[material] = count(raw[material], 99_999)
  return materials
}

function readDeals(raw: unknown): PilotState['deals'] {
  if (!isRaw(raw) || !Array.isArray(raw.taken)) return { hour: 0, taken: [] }
  return { hour: count(raw.hour), taken: raw.taken.slice(0, 24).map((deal) => count(deal, 24)) }
}

const readFaction = (raw: unknown): Faction | null => FACTIONS.find((faction) => faction === raw) ?? null

function readBattles(raw: unknown): PilotState['battles'] {
  if (!isRaw(raw)) return {}
  return Object.fromEntries(
    SYSTEM_IDS.flatMap((system) => {
      const battle = raw[system]
      const winner = isRaw(battle) ? readFaction(battle.winner) : null
      return isRaw(battle) && winner ? [[system, { hour: count(battle.hour), winner }]] : []
    }),
  )
}

/** Only what the pilot owns and what can be improved at all. */
function readRanks(raw: unknown, pilot: PilotState): PilotState['ranks'] {
  if (!isRaw(raw)) return {}
  const improved = PART_IDS.filter((part) => slotOf(part) !== 'coat' && owns(pilot, part) && count(raw[part]) > 1)
  return Object.fromEntries(improved.map((part) => [part, count(raw[part], MAX_RANK)]))
}

/** A contract that cannot be fulfilled would block the pilot for good, so anything odd is dropped and offered anew. */
function readContract(raw: unknown): Quest | null {
  if (!isRaw(raw) || !isRaw(raw.goal) || !isPlace(raw.goal.place)) return null
  const { place, type, item, kind } = raw.goal
  const amount = count(raw.goal.amount, 99)
  const xp = count(raw.xp, 5000)
  const pay = count(raw.pay, 50_000)
  const { field, guards, wandererRoute, lair } = PLACES[place]
  if (pay === 0) return null
  if (raw.id === 'delivery' && type === 'gather' && field && item === field.ore && amount > 0) {
    return { id: 'delivery', goal: { type, place, item: field.ore, amount }, xp, pay }
  }
  if (raw.id === 'patrol' && type === 'hunt' && guards.length > 0 && amount > 0) return { id: 'patrol', goal: { type, place, amount }, xp, pay }
  if (raw.id === 'giant' && type === 'giant' && wandererRoute && kind === 'marabou') return { id: 'giant', goal: { type, place, kind }, xp, pay }
  if (raw.id === 'raid' && type === 'raid' && lair) return { id: 'raid', goal: { type, place }, xp, pay }
  return null
}

/** Before the factions went to war levels were much closer together. Nobody loses one, or the way towards the next. */
function translateXp(former: number): number {
  let level = 1
  let rest = former
  let step = 200
  while (level < MAX_LEVEL && rest >= step) {
    rest -= step
    step += 120
    level += 1
  }
  return level === MAX_LEVEL ? xpAt(level) : Math.floor(xpAt(level) + (rest / step) * (xpAt(level + 1) - xpAt(level)))
}

/** Whoever played before there was any money gets paid for the chapters behind them. */
const backPay = (chapter: number): number => STORY.slice(0, chapter).reduce((sum, { pay }) => sum + pay, 0)

/** Only parts that exist, each of them once. */
function readParts(raw: unknown[]): PartId[] {
  const names = new Set(raw.map((name) => (typeof name === 'string' ? (FORMER_NAMES[name] ?? name) : null)))
  return PART_IDS.filter((part) => names.has(part))
}

/** Mounts what was mounted last time, unless the pilot does not own it. */
function mountSaved(pilot: PilotState, fit: unknown): void {
  for (const part of readParts(isRaw(fit) ? Object.values(fit) : [])) if (owns(pilot, part)) acquire(pilot, part)
}

/** Reads field by field, so an old or damaged record still makes a pilot. */
function readPilot(raw: Raw): PilotState {
  const chapter = count(raw.chapter, STORY.length)
  const pilot: PilotState = {
    faction: readFaction(raw.faction),
    battles: readBattles(raw.battles),
    xp: 'faction' in raw ? count(raw.xp) : translateXp(count(raw.xp)),
    money: 'money' in raw ? count(raw.money) : backPay(chapter),
    parts: readParts(Array.isArray(raw.parts) ? raw.parts : []),
    fit: FACTORY_FIT,
    ranks: {},
    cargo: readCargo(raw.cargo),
    stock: readStock(raw.stock),
    materials: readMaterials(raw.materials),
    plans: readParts(Array.isArray(raw.plans) ? raw.plans : []).filter((part) => part in RECIPES),
    deals: readDeals(raw.deals),
    chapter,
    contract: readContract(raw.contract),
    tally: count(raw.tally, 99),
  }
  mountSaved(pilot, raw.fit)
  pilot.ranks = readRanks(raw.ranks, pilot)
  return pilot
}

/** A tycoon is here to try everything out, so with every visit there is enough for it again. */
function refill(pilot: PilotState): PilotState {
  const { xp, money, stock, materials } = createTycoon()
  for (const material of MATERIALS) pilot.materials[material] = Math.max(pilot.materials[material], materials[material])
  for (const item of SALVAGE) pilot.stock[item] = Math.max(pilot.stock[item], stock[item])
  return { ...pilot, xp: Math.max(pilot.xp, xp), money: Math.max(pilot.money, money) }
}

/** The record of one pilot. */
export class SaveFile {
  /** Who flies when there is no record yet, and when the player starts over. */
  readonly newcomer: () => PilotState
  private readonly key: string
  private readonly welcomeBack: (pilot: PilotState) => PilotState

  constructor(key: string, newcomer: () => PilotState, welcomeBack = (pilot: PilotState): PilotState => pilot) {
    this.key = key
    this.newcomer = newcomer
    this.welcomeBack = welcomeBack
  }

  load(): PilotState {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(this.key) ?? 'null')
      return isRaw(raw) ? this.welcomeBack(readPilot(raw)) : this.newcomer()
    } catch {
      return this.newcomer()
    }
  }

  save(pilot: PilotState): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(pilot))
    } catch {
      // Private browsing can refuse storage. Progress then lasts until the page is closed.
    }
  }
}

/** With ?rich in the address, once ?bohac, somebody with money for everything flies, and the player's own record stays untouched. */
export function openSaveFile(search: string): SaveFile {
  const options = new URLSearchParams(search)
  const isRich = options.has('rich') || options.has('bohac')
  return isRich ? new SaveFile('space-mmo.save.rich', createTycoon, refill) : new SaveFile('space-mmo.save', createPilot)
}

export const hasProgress = ({ xp, chapter }: PilotState): boolean => xp > 0 || chapter > 0
