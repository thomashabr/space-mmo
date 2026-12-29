import { approachTo, flagshipOf, frontOf, mooringOf, rivalOf, strengthOf } from './battlefield.ts'
import { FLEETS, WAR } from './config.ts'
import { add, distance, normalize, scale, sub, type Vec3, vec3 } from './math.ts'
import { random, randomBetween, randomDirection } from './random.ts'
import { isPresent, specOf } from './ships.ts'
import { addSquad } from './squads.ts'
import type { FlyingKind, OrderKind, ShipState, WarOrder, WarState, World, WorldEvent } from './types.ts'
import { warpOut } from './warp.ts'

// A battle is more than a long list of targets. Every now and then the commander needs
// something from the pilot, right now, and what comes of it moves the scores.

/** Heavy ships on a run have to come this close to the flagship to do their work, in meters. */
const BOMBING_RANGE = 620
/** What is left of a ship that calls for help. */
const CRIPPLED = 0.55
/** How many levels an ace is above everybody else. */
const PROWESS = 5

const ORDER_KINDS: readonly OrderKind[] = ['bombers', 'ace', 'rescue']

/** Call once per step while neither side has the upper hand. */
export function stepOrders(world: World, war: WarState, dt: number, events: WorldEvent[]): void {
  if (!war.order) {
    war.nextOrder -= dt
    if (war.nextOrder <= 0 && world.ships.some((ship) => ship.team === 'player' && isPresent(ship))) give(world, war, events)
    return
  }
  war.order.left -= dt
  const verdict = judge(world, war.order)
  if (verdict !== null) close(world, war, war.order, verdict, events)
}

/** Called off, because something larger has happened. */
export function dropOrder(war: WarState): void {
  war.order = null
  war.nextOrder = WAR.orders.pause[0]
}

function give(world: World, war: WarState, events: WorldEvent[]): void {
  // Never the same thing twice in a row.
  const options = ORDER_KINDS.filter((kind) => kind !== war.lastOrder)
  const kind = options[Math.floor(random(world) * options.length)]
  const shipIds = CALLS[kind](world, war, events)
  war.order = { kind, shipIds, total: shipIds.length, left: WAR.orders.seconds[kind] }
  war.lastOrder = kind
  events.push({ type: 'orderGiven', order: kind })
}

/** Adds a squad and says who is in it. */
function send(world: World, events: WorldEvent[], squad: Parameters<typeof addSquad>[1]): ShipState[] {
  const id = addSquad(world, squad, events)
  return world.ships.filter((ship) => world.brains[ship.id]?.squadId === id)
}

/** Sends a ship to a point without looking left or right. */
function run(world: World, ship: ShipState, to: Vec3): void {
  Object.assign(world.brains[ship.id], { mode: 'run', post: to, wardId: null })
}

const CALLS: Record<OrderKind, (world: World, war: WarState, events: WorldEvent[]) => number[]> = {
  /** Three of them are on their way to our flagship, right past the pilot. */
  bombers(world, war, events) {
    const enemy = rivalOf(world) ?? 'mara'
    const target = mooringOf(world, war.side)
    const from = approachTo(world, enemy, 760)
    const crew: FlyingKind[] = [FLEETS[enemy].heavy, FLEETS[enemy].heavy, FLEETS[enemy].heavy]
    const ships = send(world, events, { crew, post: target, team: 'navy', faction: enemy, level: Math.max(2, strengthOf(world) - 2), position: from, heading: sub(target, from), arrivesIn: 0 })
    for (const ship of ships) run(world, ship, target)
    return ships.map(({ id }) => id)
  },
  /** Somebody who has come for the pilot and nobody else. */
  ace(world, _war, events) {
    const enemy = rivalOf(world) ?? 'mara'
    const front = frontOf(world)
    const from = approachTo(world, enemy, 700)
    const level = strengthOf(world) + PROWESS
    const [ace, ...wing] = send(world, events, { crew: [FLEETS[enemy].frigate, FLEETS[enemy].frigate, FLEETS[enemy].frigate], post: front, team: 'navy', faction: enemy, level, position: from, heading: sub(front, from), arrivesIn: 0 })
    const { shield, hull } = specOf(ace)
    Object.assign(ace, { shield: shield * 2, hull: hull * 2 })
    for (const mate of wing) mate.level = strengthOf(world)
    return [ace.id]
  },
  /** One of ours limps home with raiders on its heels. */
  rescue(world, war, events) {
    const enemy = rivalOf(world) ?? 'mara'
    const front = frontOf(world)
    const home = mooringOf(world, war.side)
    const { x, y, z } = randomDirection(world)
    const from = add(front, vec3(x * 420, y * 120, z * 420))
    const level = strengthOf(world)
    const [cripple] = send(world, events, { crew: [FLEETS[war.side].heavy], post: home, team: 'navy', faction: war.side, level, position: from, heading: sub(home, from), arrivesIn: 0 })
    const { hull } = specOf(cripple)
    Object.assign(cripple, { shield: 0, hull: hull * CRIPPLED })
    run(world, cripple, home)
    const behind = add(from, scale(normalize(sub(from, home)), 520))
    const raiders = send(world, events, { crew: [FLEETS[enemy].frigate, FLEETS[enemy].frigate], post: front, team: 'navy', faction: enemy, level, position: behind, heading: sub(from, behind), arrivesIn: 0.6 })
    for (const { id } of raiders) world.brains[id].preyId = cripple.id
    return [cripple.id]
  },
}

/** True or false once it is decided, null as long as it is not. */
function judge(world: World, { kind, shipIds, left }: WarOrder): boolean | null {
  const alive = world.ships.filter((ship) => ship.alive && shipIds.includes(ship.id))
  if (kind === 'rescue') return alive.length === 0 ? false : left <= 0 ? true : null
  if (alive.length === 0) return true
  if (kind === 'bombers' && alive.some((ship) => distance(ship.position, world.brains[ship.id].post) < BOMBING_RANGE)) return false
  return left <= 0 ? false : null
}

function close(world: World, war: WarState, { kind, shipIds }: WarOrder, hasWon: boolean, events: WorldEvent[]): void {
  const winner = hasWon ? war.side : (rivalOf(world) ?? 'mara')
  war.scores[winner] = Math.min(WAR.goal, war.scores[winner] + WAR.orders.points)
  war.order = null
  war.nextOrder = randomBetween(world, ...WAR.orders.pause)
  // Whoever has done what they came for does not stay for the rest.
  for (const ship of world.ships) if (shipIds.includes(ship.id) && ship.alive && !ship.warp) warpOut(ship, events)
  const target = flagshipOf(world, war.side)
  if (kind === 'bombers' && !hasWon && target) events.push({ type: 'giantCracked', giantId: target.id, position: target.position, size: 60 })
  events.push({ type: 'orderClosed', order: kind, hasWon, points: WAR.orders.points })
}
