// Hulls, guns, engines and coats of paint: what they do to a ship and how to get them.
// Most of them are for sale. Their names and looks live outside of the rules.

import { FACTORY_GUN, type GunSpec, PLAIN, type ShipSpec } from './config.ts'
import type { CoatId, EngineId, Fit, GunId, HullId, PartId, Ranks, Salvage, ShipKind, Slot, Stock } from './types.ts'

export interface Offer {
  price: number
  /** Pilots below this level cannot buy it yet. */
  level: number
  /** Nobody sells it. It has to be taken from a boss. */
  trophy?: true
}

const TROPHY: Offer = { price: 0, level: 1, trophy: true }

/** How they fly and how much they can take is in config.ts. `hold` is the number of pieces of ore on board, `firepower` a multiple of the damage. */
export const HULLS: Record<HullId, Offer & { hold: number; firepower: number }> = {
  /** Ironclad: a cruiser that can do everything. */
  ironclad: { price: 0, level: 1, hold: 40, firepower: 1 },
  /** Saturn: fast, nimble and hard to pin down. */
  saturn: { price: 45_000, level: 6, hold: 30, firepower: 1.05 },
  /** Obelisk: a fortress with a hold that never seems to fill up. */
  obelisk: { price: 180_000, level: 12, hold: 90, firepower: 1.2 },
  /** Kraken: the reason why anybody gets up in the morning. */
  kraken: { price: 1_000_000, level: 20, hold: 120, firepower: 1.45 },
}

/** Only pilots fly these. Everybody else has a ship of a kind that nobody sells. */
export const isHull = (kind: ShipKind): kind is HullId => kind in HULLS

/** Every gun fits into the turrets of every hull. */
export const GUNS: Record<GunId, Offer & { gun: GunSpec }> = {
  /** Hail: a steady stream that forgives bad aim. */
  hail: { price: 0, level: 1, gun: FACTORY_GUN },
  /** Cloudburst: tears apart whatever is right in front of it and nothing else. */
  cloudburst: {
    price: 2600,
    level: 2,
    gun: { ...PLAIN, damage: 6, interval: 0.42, bolts: 7, speed: 820, life: 0.6, energy: 4.6, spread: 0.05, reach: 1.15 },
  },
  /** Thunder: slow shells that burst, best against turrets, squads and giants. */
  thunder: {
    price: 9500,
    level: 4,
    gun: { ...PLAIN, damage: 40, interval: 0.56, speed: 640, life: 2.2, energy: 6.4, spread: 0.002, blast: 36, reach: 1.45 },
  },
  /** Lightning: there before anybody hears it, and shields hardly slow it down. */
  lightning: {
    price: 26000,
    level: 7,
    gun: { ...PLAIN, damage: 62, interval: 0.85, speed: 3400, life: 0.7, energy: 9.5, spread: 0, piercing: 0.5, reach: 2.2 },
  },
  /** Ball lightning: finds its way by itself and strikes everybody it passes. */
  balllightning: {
    ...TROPHY,
    gun: {
      ...PLAIN,
      damage: 44,
      interval: 0.7,
      speed: 400,
      life: 3.4,
      energy: 7,
      spread: 0.004,
      homing: 1.9,
      discharge: { range: 150, damage: 7, interval: 0.11 },
      reach: 1.5,
    },
  },
}

/** Multiples of what the ship does with the engine it comes with. */
type Tuning = Partial<
  Record<
    'maxSpeed' | 'boostSpeed' | 'strafeSpeed' | 'grip' | 'boostGrip' | 'pitchRate' | 'yawRate' | 'rollRate' | 'energy' | 'energyRegen' | 'boostDrain',
    number
  >
>

export const ENGINES: Record<EngineId, Offer & { tuning: Tuning; mending?: number }> = {
  /** Trade wind: reliable, does everything a little. */
  tradewind: { price: 0, level: 1, tuning: {} },
  /** Whirl: movable nozzles that throw the ship around corners. */
  whirlwind: {
    price: 4800,
    level: 3,
    tuning: { pitchRate: 1.35, yawRate: 1.4, rollRate: 1.3, strafeSpeed: 1.7, grip: 1.5, boostGrip: 1.6 },
  },
  /** Monsoon: a reactor that never runs dry, for hungry guns and long boosts. */
  monsoon: { price: 12000, level: 5, tuning: { energy: 1.6, energyRegen: 1.7, boostDrain: 0.75, maxSpeed: 1.05 } },
  /** Mistral: nothing in the system is faster, but it wants wide turns. */
  mistral: { price: 30000, level: 8, tuning: { maxSpeed: 1.3, boostSpeed: 1.45, pitchRate: 0.92, yawRate: 0.92 } },
  /** Solar wind: fast, never out of breath, and the shield fills up while it blows. */
  solarwind: {
    ...TROPHY,
    tuning: { maxSpeed: 1.2, boostSpeed: 1.32, pitchRate: 1.16, yawRate: 1.18, strafeSpeed: 1.3, grip: 1.25, boostGrip: 1.3, energy: 1.3, energyRegen: 1.4, boostDrain: 0.6 },
    mending: 15,
  },
}

export const COATS: Record<CoatId, Offer> = {
  vela: { price: 0, level: 1 },
  mara: { price: 900, level: 1 },
  kingfisher: { price: 4000, level: 1 },
  midnight: { price: 14000, level: 5 },
  blueonion: { price: 45000, level: 10 },
  /** For somebody who already has everything. */
  gold: { price: 1_000_000, level: 20 },
  firebird: TROPHY,
}

const SHELVES: Record<Slot, Record<string, Offer>> = { hull: HULLS, gun: GUNS, engine: ENGINES, coat: COATS }
export const SLOTS = Object.keys(SHELVES) as Slot[]

/** Every part of one slot, cheapest first and trophies at the end. */
export const partsFor = <S extends Slot>(slot: S): Fit[S][] => Object.keys(SHELVES[slot]) as Fit[S][]

export const PART_IDS: readonly PartId[] = SLOTS.flatMap((slot) => partsFor(slot))

export function slotOf(part: PartId): Slot {
  const slot = SLOTS.find((candidate) => part in SHELVES[candidate])
  if (!slot) throw new Error(`Nobody sells ${part}.`)
  return slot
}

export const offerOf = (part: PartId): Offer => SHELVES[slotOf(part)][part]

/** What a pilot may buy from this level on. */
export const unlockedAt = (level: number): PartId[] => PART_IDS.filter((part) => offerOf(part).price > 0 && offerOf(part).level === level)

/** What everybody starts with. */
export const FACTORY_FIT: Fit = { hull: 'ironclad', gun: 'hail', engine: 'tradewind', coat: 'vela' }
export const FACTORY_RANKS: Ranks = { hull: 1, gun: 1, engine: 1 }

/** What the workshop needs to make a part better. */
export interface Upgrade extends Stock {
  price: number
}

/** The first one leads from rank 1 to rank 2. It is the same for every part, but the dear ones gain more by it. */
const UPGRADES: readonly Upgrade[] = [
  { scrap: 8, coil: 0, seed: 0, price: 500 },
  { scrap: 16, coil: 3, seed: 0, price: 2200 },
  { scrap: 28, coil: 8, seed: 1, price: 8000 },
  { scrap: 45, coil: 16, seed: 3, price: 24000 },
]
export const MAX_RANK = UPGRADES.length + 1
export const SALVAGE: readonly Salvage[] = ['scrap', 'coil', 'seed']

/** What it takes to improve a part of this rank, null once it is perfect. */
export const upgradeFrom = (rank: number): Upgrade | null => UPGRADES[rank - 1] ?? null

/** What every rank adds to what a hull, a gun or an engine does when it is new. */
const GAIN = { armor: 0.1, damage: 0.09, thrust: 0.035, energy: 0.08 }

const strengthen = (gun: GunSpec, factor: number): GunSpec => ({
  ...gun,
  damage: gun.damage * factor,
  discharge: gun.discharge && { ...gun.discharge, damage: gun.discharge.damage * factor },
})

const THRUST = ['maxSpeed', 'boostSpeed', 'strafeSpeed', 'grip', 'boostGrip', 'pitchRate', 'yawRate'] as const

/** Puts guns and engine into the numbers of a hull. Paint changes nothing but the looks. */
export function applyFit(base: ShipSpec, { hull, gun, engine }: Fit, ranks: Ranks): ShipSpec {
  const { tuning, mending = 0 } = ENGINES[engine]
  const firepower = HULLS[hull].firepower * (1 + (ranks.gun - 1) * GAIN.damage)
  const armor = 1 + (ranks.hull - 1) * GAIN.armor
  const spec = { ...base, shield: base.shield * armor, hull: base.hull * armor, gun: strengthen(GUNS[gun].gun, firepower), boostMending: mending }
  for (const [name, factor] of Object.entries(tuning)) spec[name as keyof Tuning] *= factor
  for (const name of THRUST) spec[name] *= 1 + (ranks.engine - 1) * GAIN.thrust
  spec.energyRegen *= 1 + (ranks.engine - 1) * GAIN.energy
  return spec
}
