import { LANE, MAYDAY } from './config.ts'
import { idleInput, steerTowards, throttleFor } from './flight.ts'
import { addScaled, distance, dot, lengthOf, scale, sub } from './math.ts'
import { dropItem } from './drops.ts'
import { randomDirection } from './random.ts'
import { addShip, isPresent, specOf } from './ships.ts'
import type { Alarm, Errand, Lane, Ore, PilotInput, ShipState, TraderKind, World, WorldEvent } from './types.ts'
import { warpIn, warpOut } from './warp.ts'

// Traders keep to their lane: in, a while at the dock and out again. Once somebody
// is after them they only want to get away, and are grateful for any help.

/** Pieces of cargo that can be saved from a wreck. */
const PIECES: Record<TraderKind, number> = { pelican: 14, magpie: 7 }
/** A trader closer to its berth than this many meters, and as slow in meters per second, has arrived. */
const MOORED = 2.5

interface NewTrader {
  kind: TraderKind
  level: number
  lane: Lane
  dock: number | null
  /** Seconds it will stay at the dock. */
  rest: number
  cargo: Ore
  callsign: number
  /** Meters it has already flown along the lane. Null for somebody who jumps in at its start. */
  along?: number | null
}

export function sendTrader(world: World, { kind, level, lane, along = null, dock, rest, cargo, callsign }: NewTrader): ShipState {
  const ship = addShip(world, { kind, team: 'flock', level, position: addScaled(lane.start, lane.course, along ?? 0), heading: lane.course })
  const moored = dock !== null && along === lane.stopAfter
  world.errands[ship.id] = { lane, stage: dock === null ? 'outbound' : moored ? 'docked' : 'inbound', dock, rest, cargo, callsign, alarm: null }
  if (moored) ship.velocity = scale(ship.velocity, 0)
  if (along === null) warpIn(ship)
  return ship
}

/** Pilots who shoot at traders are a danger as well, but nobody calls other pilots because of them. */
const isHarassed = (world: World, ship: ShipState): boolean =>
  ship.secondsSinceDamage < 6 && world.ships.some((other) => other.wanted > 0 && isPresent(other) && distance(other.position, ship.position) < MAYDAY.range)

export function thinkTrader(world: World, ship: ShipState, errand: Errand, dt: number, events: WorldEvent[]): PilotInput {
  const spec = specOf(ship)
  const { lane, alarm } = errand
  const along = dot(sub(ship.position, lane.start), lane.course)
  const ahead = Math.max(70, lengthOf(ship.velocity) * 2.5)
  const aim = sub(addScaled(lane.start, lane.course, along + ahead), ship.position)
  const input = { ...idleInput(), ...steerTowards(ship, aim) }
  const hurry = alarm !== null || isHarassed(world, ship)

  if (errand.stage === 'docked') errand.rest -= dt
  if (errand.stage !== 'outbound' && (hurry || errand.rest <= 0)) errand.stage = 'outbound'
  if (errand.stage === 'docked') return { ...input, throttle: -1 }
  if (errand.stage === 'inbound') {
    const left = lane.stopAfter - along
    if (left < MOORED && lengthOf(ship.velocity) < MOORED) errand.stage = 'docked'
    // A quarter of the grip slows down as fast as possible without gliding past the dock.
    return { ...input, throttle: throttleFor(spec, Math.min(spec.maxSpeed, (left * spec.grip) / 4)) }
  }
  const mayLeave = alarm ? alarm.age > MAYDAY.escapeSeconds : along > lane.leaveAfter
  if (mayLeave) warpOut(ship, events)
  // The first meters away from the dock are slow, afterwards there is nothing left to wait for.
  const pace = along < lane.stopAfter + LANE.departure / 4 && lane.stopAfter < lane.leaveAfter ? 0 : 0.4
  return { ...input, throttle: hurry ? 1 : pace, boost: hurry }
}

/** Pirates who are awake and close to the trader. */
const threatsOf = (world: World, trader: ShipState): ShipState[] =>
  world.ships.filter((ship) => {
    const brain = world.brains[ship.id]
    return ship.team === 'pirate' && brain && brain.mode !== 'patrol' && isPresent(ship) && distance(ship.position, trader.position) < MAYDAY.range
  })

/** Follows what happens to the traders. Call after all shots of the step have landed. */
export function stepErrands(world: World, dt: number, events: WorldEvent[]): void {
  for (const id of Object.keys(world.errands).map(Number)) {
    const errand = world.errands[id]
    const trader = world.ships.find((ship) => ship.id === id)
    if (trader && !trader.alive && !trader.warp) lose(world, trader, errand, events)
    if (!trader?.alive) {
      delete world.errands[id]
      continue
    }
    if (trader.warp) {
      if (errand.alarm && trader.warp.way === 'out') endAlarm(world, trader, errand, errand.alarm, events)
      continue
    }
    const threats = threatsOf(world, trader)
    if (!errand.alarm && threats.some((pirate) => world.brains[pirate.id].preyId === id)) {
      errand.alarm = { age: 0, quiet: 0, helpers: [] }
      events.push({ type: 'maydayCalled', shipId: id, position: trader.position })
    }
    const { alarm } = errand
    if (!alarm) continue
    alarm.age += dt
    alarm.quiet = threats.length > 0 ? 0 : alarm.quiet + dt
    rememberHelpers(world, trader, alarm, events)
    if (alarm.quiet > MAYDAY.quietSeconds) endAlarm(world, trader, errand, alarm, events)
  }
}

function rememberHelpers(world: World, trader: ShipState, alarm: Alarm, events: readonly WorldEvent[]): void {
  for (const event of events) {
    if (event.type !== 'shipHit' || event.attackerId === null || !world.pilots[event.attackerId] || alarm.helpers.includes(event.attackerId)) continue
    const victim = world.ships.find((ship) => ship.id === event.shipId)
    if (victim?.team === 'pirate' && distance(victim.position, trader.position) < MAYDAY.range) alarm.helpers.push(event.attackerId)
  }
}

/** The trader is out of danger and thanks everybody who had a part in it. */
function endAlarm(world: World, trader: ShipState, errand: Errand, alarm: Alarm, events: WorldEvent[]): void {
  errand.alarm = null
  const [pay, payPerLevel] = MAYDAY.pay
  const [xp, xpPerLevel] = MAYDAY.xp
  for (const shipId of alarm.helpers) {
    if (world.ships.some((ship) => ship.id === shipId && ship.wanted > 0)) continue
    events.push({ type: 'traderSaved', shipId, traderId: trader.id, pay: pay + payPerLevel * trader.level, xp: xp + xpPerLevel * trader.level })
  }
}

function lose(world: World, trader: ShipState, { cargo, callsign }: Errand, events: WorldEvent[]): void {
  const kind = trader.kind as TraderKind
  events.push({ type: 'traderLost', shipId: trader.id, kind, callsign, position: trader.position })
  for (let i = 0; i < PIECES[kind]; i++) {
    dropItem(world, cargo, addScaled(trader.position, randomDirection(world), 12), addScaled(scale(trader.velocity, 0.4), randomDirection(world), 70))
  }
}
