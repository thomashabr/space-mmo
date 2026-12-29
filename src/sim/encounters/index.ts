import { PLACES, systemOf } from '../atlas.ts'
import { ENCOUNTERS, TRAFFIC } from '../config.ts'
import type { Vec3 } from '../math.ts'
import { random, randomBetween } from '../random.ts'
import { HUB } from '../hub.ts'
import { isInTheOpen, isRushing } from '../rush.ts'
import { isPresent } from '../ships.ts'
import { areHostile } from '../sides.ts'
import type { Chance, EncounterKind, ShipState, World, WorldEvent } from '../types.ts'
import { play, spotFor } from './scenes.ts'
import { findPlan } from '../craft.ts'
import { FRIENDLY, GRABBING, TABLES, VISITING } from './tables.ts'

// Decides when something happens. There is always a stretch of peace, nobody knows
// how long it lasts, and what comes afterwards depends on the system.

export const createChance = (): Chance => ({ next: ENCOUNTERS.first, signal: null, last: null })

const isLearning = (world: World): boolean => Object.values(world.pilots).every(({ chapter }) => chapter < TRAFFIC.peaceUntil)

/** Rolls the dice of the system the pilots are in. */
export function choose(world: World, ship: ShipState): EncounterKind {
  const isUnderWay = isRushing(ship)
  const options = (Object.entries(TABLES[systemOf(world.place)]) as [EncounterKind, number][]).filter(
    ([kind]) =>
      kind !== world.chance.last &&
      (isUnderWay || VISITING.has(kind)) &&
      (!isLearning(world) || FRIENDLY.has(kind)) &&
      (kind !== 'skirmish' || ship.faction !== null) &&
      (kind !== 'freighter' || ship.level >= ENCOUNTERS.freighterFrom),
  )
  let roll = random(world) * options.reduce((sum, [, weight]) => sum + weight, 0)
  for (const [kind, weight] of options) if ((roll -= weight) < 0) return kind
  return 'convoy'
}

/** Somebody else already sees to it that nobody gets bored here. */
function isBusy(world: World, ship: ShipState): boolean {
  if (world.war || world.raid || world.giants.length > 0 || PLACES[world.place].market || world.place === HUB) return true
  return world.ships.some((other) => areHostile(ship, other) && isPresent(other)) || Object.keys(world.errands).length > 0
}

function pause(world: World, ship: ShipState): readonly [number, number] {
  if (isRushing(ship)) return ENCOUNTERS.pauses.rush
  return isInTheOpen(world) ? ENCOUNTERS.pauses.open : ENCOUNTERS.pauses.place
}

const rest = (world: World, ship: ShipState): void => {
  world.chance.next = randomBetween(world, ...pause(world, ship))
}

/** Call once per step with the pilot everything turns around. */
export function stepChance(world: World, ship: ShipState, dt: number, events: WorldEvent[]): void {
  const { chance } = world
  if (events.some((event) => event.type === 'rushEnded' && event.shipId === ship.id)) {
    if (chance.signal) begin(world, ship, chance.signal.kind, events)
    rest(world, ship)
    return
  }
  // Those who set off do not have to wait as long as those who stay.
  if (events.some((event) => event.type === 'rushLaunched')) rest(world, ship)
  if (chance.signal) {
    if (ship.rush?.phase === 'stop') return
    chance.signal.left -= dt
    if (chance.signal.left > 0 && isRushing(ship)) return
    events.push({ type: 'signalLost', kind: chance.signal.kind })
    chance.signal = null
    rest(world, ship)
    return
  }
  if (!ship.alive || ship.jump || ship.rush?.phase === 'stop' || ship.rush?.phase === 'leave') return
  if (!isRushing(ship) && isBusy(world, ship)) return
  chance.next -= dt
  if (chance.next > 0) return
  const kind = choose(world, ship)
  chance.last = kind
  if (isRushing(ship)) {
    chance.signal = { kind, left: ENCOUNTERS.signalSeconds }
    events.push({ type: 'signalFound', kind })
    return
  }
  begin(world, ship, kind, events)
  rest(world, ship)
}

/** Pays whoever has brought the captain down. Without a pilot behind it the price on the head is lost. */
export function settleBounty(world: World, events: WorldEvent[]): void {
  const { bounty } = world
  if (!bounty) return
  const end = events.find((event) => event.type === 'shipDestroyed' && event.shipId === bounty.shipId)
  if (end?.type !== 'shipDestroyed') return
  world.bounty = null
  const pilot = end.attackerId === null ? undefined : world.pilots[end.attackerId]
  if (!pilot || end.attackerId === null) return
  const money = ENCOUNTERS.bounty * end.level
  const plan = random(world) < ENCOUNTERS.plan ? findPlan(world, pilot) : null
  pilot.money += money
  if (plan) pilot.plans.push(plan)
  events.push({ type: 'bountyPaid', shipId: end.attackerId, clan: bounty.clan, money, plan })
}

function begin(world: World, ship: ShipState, kind: EncounterKind, events: WorldEvent[]): void {
  world.chance.signal = null
  play(world, ship, kind, events)
  events.push({ type: 'encountered', kind, clan: systemOf(world.place) })
}

/** Pirates do not wait until somebody stops. */
export const isCaught = ({ chance: { signal } }: World): boolean => signal !== null && GRABBING.has(signal.kind) && signal.left < ENCOUNTERS.signalSeconds - ENCOUNTERS.grabSeconds

export const signalSpot = (world: World, heading: Vec3): Vec3 | null => (world.chance.signal ? spotFor(world, world.chance.signal.kind, heading) : null)
