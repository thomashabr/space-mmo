import { systemOf } from './atlas.ts'
import { random } from './random.ts'
import type { Faction, Outcome, PilotState, PlaceId, SystemId, World } from './types.ts'

// The war for the galaxy. Both factions have a system nobody can take from them. The
// ones in between change hands: every hour the fleets meet in front of another one, and
// whoever wins there keeps it until the war comes back.

export const FACTIONS = ['vela', 'mara'] as const satisfies Faction[]
export const enemyOf = (faction: Faction): Faction => (faction === 'vela' ? 'mara' : 'vela')

export const CAPITALS: Record<Faction, SystemId> = { vela: 'lighthouse', mara: 'nursery' }

/** What both sides want, in the order in which the war comes around, and where the fleets meet. */
export const FRONTS: readonly { system: SystemId; battlefield: PlaceId }[] = [
  { system: 'campfire', battlefield: 'tinderbox' },
  { system: 'duet', battlefield: 'crescendo' },
  { system: 'metronome', battlefield: 'offbeat' },
]

const HOUR = 3600

export interface Front {
  hour: number
  system: SystemId
  battlefield: PlaceId
  /** Seconds until the war moves on. */
  left: number
}

export function frontAt(now: number): Front {
  const hour = Math.floor(now / HOUR)
  return { hour, ...FRONTS[hour % FRONTS.length], left: (hour + 1) * HOUR - now }
}

/** A battle can be won once an hour. After that it is only practice. */
export const hasWon = ({ faction, battles }: PilotState, { hour, system }: Front): boolean =>
  battles[system]?.hour === hour && battles[system].winner === faction

/** Seconds until the fleets meet in a system, 0 while they do. Null where there is nothing to win. */
export function untilBattle(system: SystemId, now: number): number | null {
  const turn = FRONTS.findIndex((front) => front.system === system)
  if (turn < 0) return null
  const { hour, left } = frontAt(now)
  const wait = (turn - (hour % FRONTS.length) + FRONTS.length) % FRONTS.length
  return wait === 0 ? 0 : (wait - 1) * HOUR + left
}

export const isBattlefield = (place: PlaceId): boolean => FRONTS.some(({ battlefield }) => battlefield === place)

/** A battlefield is only on the map while somebody fights there. */
export const isDeserted = (place: PlaceId, now: number): boolean => isBattlefield(place) && frontAt(now).battlefield !== place

/** The battle that somebody joins who arrives now. Whoever was on their way when the war moved on still gets to fight. */
export function battleAt(place: PlaceId, now: number): { hour: number; system: SystemId } | null {
  const turn = FRONTS.findIndex(({ battlefield }) => battlefield === place)
  if (turn < 0) return null
  const { hour } = frontAt(now)
  return { hour: hour - ((hour - turn + FRONTS.length) % FRONTS.length), system: FRONTS[turn].system }
}

/** How a battle ended that no pilot took part in. The same dice for everybody. */
const outcomeOf = (hour: number): Outcome => ({ hour, winner: random({ randomState: hour }) < 0.5 ? 'vela' : 'mara' })

/** Whom a system belongs to, null for those that stay out of the war. */
export function ownerOf(system: SystemId, now: number, battles: PilotState['battles'] = {}): Faction | null {
  const capital = FACTIONS.find((faction) => CAPITALS[faction] === system)
  if (capital) return capital
  const turn = FRONTS.findIndex((front) => front.system === system)
  if (turn < 0) return null
  const { hour } = frontAt(now)
  // The latest battle that is over for sure. The one of this hour only counts for those who have fought it.
  const last = hour - ((hour - turn + FRONTS.length) % FRONTS.length || FRONTS.length)
  const own = battles[system]
  return (own && own.hour >= last ? own : outcomeOf(last)).winner
}

/** The side of whoever plays here. All pilots of a world fight for the same one. */
export const sideOf = (world: World): Faction | null => Object.values(world.pilots)[0]?.faction ?? null

/** Whom the place belongs to, as far as the pilots here care. Those who have not chosen a side yet only ever meet pirates. */
export function hostOf(world: World): Faction | null {
  const [pilot] = Object.values(world.pilots)
  return pilot?.faction ? ownerOf(systemOf(world.place), world.now, pilot.battles) : null
}

/** Chooses a side, or changes it. The systems won for the old one stay with it. */
export function enlist(pilot: PilotState, faction: Faction): void {
  pilot.faction = faction
}
