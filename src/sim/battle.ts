import { PLACES } from './atlas.ts'
import { approachTo, type Berth, berth, flagshipOf, frontOf, isHeavy, MELEE, mooringOf, strengthOf } from './battlefield.ts'
import { FLEETS, WAR } from './config.ts'
import { giveXp } from './experience.ts'
import { addGiant, escape } from './giants.ts'
import { add, addScaled, lengthOf, normalize, sub, type Vec3, vec3 } from './math.ts'
import { dropOrder, stepOrders } from './orders.ts'
import { randomBetween, randomDirection } from './random.ts'
import { addSquad } from './squads.ts'
import type { Faction, FlagshipKind, WarStage, WarshipKind, WarState, World, WorldEvent } from './types.ts'
import { battleAt, enemyOf, sideOf } from './war.ts'
import { warpOut } from './warp.ts'

// The battle for a system. Both fleets fight until one of them has the upper hand. Then
// the shield of the other flagship breaks, and a single pilot can bring it down.

export const FLAGSHIPS: Record<Faction, FlagshipKind> = { vela: 'meridian', mara: 'hunger' }

/** How far a flagship turns its nose from the enemy towards the pilots. The Hunger shows them its mouth, the Meridian its city. */
const STANCE: Record<FlagshipKind, number> = { meridian: -0.5, hunger: 0.4 }
/** Where fresh ships come out: meters before the front, and how far apart the wings are. */
const ARRIVAL = { short: 620, spread: 260 }
/** Meters around the middle in which the battle is on when a pilot arrives. */
const SPRAWL = 430
/** No enemy is closer than this many meters when a pilot comes in. */
const WELCOME = 900
/** Somebody always flies beside the pilots when they come in. */
const ESCORT: Berth = { ahead: 230, right: -120, up: 14 }
/** Seconds in which one ship of a beaten fleet after another jumps away. */
const RETREAT_SECONDS = 2.6

/** Fills the place with both fleets if there is a war, which has been going on for a while when the first pilot comes in. */
export function openBattle(world: World, events: WorldEvent[]): void {
  world.war = null
  const battle = battleAt(world.place, world.now)
  const side = sideOf(world)
  if (!battle || !side) return
  const { ours, theirs } = WAR.scores
  world.war = {
    hour: battle.hour,
    system: battle.system,
    side,
    stage: 'clash',
    age: 0,
    left: WAR.clashSeconds,
    scores: side === 'vela' ? { vela: ours, mara: theirs } : { vela: theirs, mara: ours },
    reserves: { vela: WAR.reserveSeconds, mara: WAR.reserveSeconds },
    salvoIn: 3,
    order: null,
    lastOrder: null,
    nextOrder: WAR.orders.first,
  }
  const enemy = enemyOf(side)
  const [here, there] = [mooringOf(world, side), mooringOf(world, enemy)]
  moor(world, side, here, there)
  moor(world, enemy, there, here)
  const middle = berth(world, MELEE)
  for (const faction of [side, enemy]) {
    const { frigates, heavies } = fleetOf(world.war, faction)
    const wings: Wing[] = Array.from({ length: heavies }, () => ['heavy', 'frigate'])
    for (let i = heavies; i < frigates; i += 2) wings.push(i + 1 < frigates ? ['frigate', 'frigate'] : ['frigate'])
    for (const [i, wing] of wings.entries()) {
      const offset = randomDirection(world)
      const scattered = add(middle, vec3(offset.x * SPRAWL, offset.y * SPRAWL * 0.4, offset.z * SPRAWL))
      const position = faction === side ? (i === heavies ? berth(world, ESCORT) : scattered) : keepAway(world, scattered)
      sendWing(world, faction, wing, position, events)
    }
  }
}

function moor(world: World, faction: Faction, position: Vec3, enemy: Vec3): void {
  const kind = FLAGSHIPS[faction]
  const pilots = PLACES[world.place].arrival.position
  const flat = (to: Vec3): Vec3 => normalize(vec3(to.x - position.x, 0, to.z - position.z))
  addGiant(world, { kind, faction, position, heading: addScaled(flat(enemy), flat(pilots), STANCE[kind]), level: strengthOf(world) })
}

/** How many ships of a side fight at the same time. Once the line of the enemy is broken, few of them still come to help. */
function fleetOf({ side, stage }: WarState, faction: Faction): { frigates: number; heavies: number } {
  const { frigates, heavies } = WAR.fleets[faction]
  if (faction === side) return { frigates, heavies }
  return stage === 'breach' ? { frigates: Math.ceil(frigates / 2), heavies: 1 } : { frigates: frigates + WAR.outnumbered, heavies }
}

/** A few ships that fly together, the leader first. */
type Wing = ('frigate' | 'heavy')[]

/** Pilots get a moment to look around before anybody shoots at them. */
function keepAway(world: World, position: Vec3): Vec3 {
  const { arrival } = PLACES[world.place]
  const way = sub(position, arrival.position)
  const gap = lengthOf(way)
  return gap < WELCOME ? addScaled(arrival.position, gap > 0 ? normalize(way) : normalize(arrival.heading), WELCOME) : position
}

/** Without `arrivesIn` they have been in the middle of it all along. */
function sendWing(world: World, faction: Faction, wing: Wing, position: Vec3, events: WorldEvent[], arrivesIn?: number): void {
  const post = frontOf(world)
  const crew = wing.map((size): WarshipKind => FLEETS[faction][size])
  addSquad(world, { crew, post, team: 'navy', faction, level: strengthOf(world), position, heading: sub(post, position), arrivesIn }, events)
}

/** Fresh ships come out right where the fight is, on their side of it. */
function sendReserves(world: World, faction: Faction, wing: Wing, events: WorldEvent[]): void {
  if (!flagshipOf(world, faction)) return
  const { x, y, z } = randomDirection(world)
  sendWing(world, faction, wing, add(approachTo(world, faction, ARRIVAL.short), vec3(x * ARRIVAL.spread, y * ARRIVAL.spread * 0.5, z * ARRIVAL.spread)), events, 0)
}

/** Call with everything that happened in the step. */
export function stepBattle(world: World, dt: number, events: WorldEvent[]): void {
  const { war } = world
  if (!war) return
  war.age += dt
  war.left = Math.max(0, war.left - dt)
  switch (war.stage) {
    case 'clash':
      for (const event of events) if (event.type === 'shipDestroyed') keepScore(world, war, event)
      callReserves(world, war, dt, events)
      fireSalvos(world, war, dt, events)
      stepOrders(world, war, dt, events)
      judge(world, war, events)
      break
    case 'breach':
      callReserves(world, war, dt, events)
      fireSalvos(world, war, dt, events)
      hunt(world, war, events)
      break
    case 'won':
      retreat(world, war, enemyOf(war.side), events)
      break
    case 'lost':
      retreat(world, war, war.side, events)
      break
  }
}

/** Either their flagship dies or it gets away. Once it is falling apart, it is too late for the second. */
function hunt(world: World, war: WarState, events: WorldEvent[]): void {
  const enemy = enemyOf(war.side)
  const flagship = flagshipOf(world, enemy)
  const isOver = war.left === 0 && flagship?.phase !== 'dying'
  if (isOver && flagship) escape(flagship, events)
  if (isOver || events.some((event) => event.type === 'giantDestroyed' && event.faction === enemy)) finish(world, war, true, events)
}

function keepScore(world: World, { scores }: WarState, { faction, kind, team, attackerId }: Extract<WorldEvent, { type: 'shipDestroyed' }>): void {
  if (!faction) return
  const { pilot, heavy, frigate } = WAR.points
  const worth = team === 'player' ? pilot : isHeavy(kind) ? heavy : frigate
  const isHeroic = attackerId !== null && world.pilots[attackerId] !== undefined
  const winner = enemyOf(faction)
  scores[winner] = Math.min(WAR.goal, scores[winner] + worth * (isHeroic ? WAR.heroism : 1))
}

function judge(world: World, war: WarState, events: WorldEvent[]): void {
  const { scores, side, left } = war
  const [ours, theirs] = [scores[side], scores[enemyOf(side)]]
  if (ours < WAR.goal && theirs < WAR.goal && left > 0) return
  if (ours >= theirs) enterStage(war, 'breach', WAR.breachSeconds, events)
  else finish(world, war, false, events)
}

function enterStage(war: WarState, stage: WarStage, left: number, events: WorldEvent[]): void {
  Object.assign(war, { stage, age: 0, left })
  dropOrder(war)
  events.push({ type: 'warStage', stage, side: war.side })
}

/** Keeps the fight going. A fleet never gets more ships than it began with. */
function callReserves(world: World, war: WarState, dt: number, events: WorldEvent[]): void {
  for (const faction of [war.side, enemyOf(war.side)]) {
    war.reserves[faction] -= dt
    if (war.reserves[faction] > 0) continue
    war.reserves[faction] = WAR.reserveSeconds
    const present = world.ships.filter((ship) => ship.team === 'navy' && ship.faction === faction && ship.alive && !ship.mount)
    const fleet = fleetOf(war, faction)
    const heavies = present.filter(({ kind }) => isHeavy(kind)).length
    const missing = fleet.frigates + heavies - present.length
    if (heavies < fleet.heavies) sendReserves(world, faction, ['heavy', 'frigate'], events)
    else if (missing > 0) sendReserves(world, faction, missing > 1 ? ['frigate', 'frigate'] : ['frigate'], events)
  }
}

/** The flagships keep hammering at each other over the heads of everybody else. */
function fireSalvos(world: World, war: WarState, dt: number, events: WorldEvent[]): void {
  war.salvoIn -= dt
  if (war.salvoIn > 0) return
  war.salvoIn = randomBetween(world, ...WAR.salvo)
  const faction = Math.floor(war.age) % 2 ? 'vela' : 'mara'
  const [from, to] = [flagshipOf(world, faction), flagshipOf(world, enemyOf(faction))]
  if (from?.phase === 'fight' && to) events.push({ type: 'salvoFired', faction, giantId: from.id, targetId: to.id, position: from.position })
}

/** A beaten fleet jumps away, one ship after another. */
function retreat(world: World, war: WarState, faction: Faction, events: WorldEvent[]): void {
  const flagship = flagshipOf(world, faction)
  if (flagship?.phase === 'fight' && war.age > RETREAT_SECONDS) escape(flagship, events)
  for (const ship of world.ships) {
    if (ship.team !== 'navy' || ship.faction !== faction || ship.mount || ship.warp || !ship.alive) continue
    if (war.age > ((ship.id % 12) / 12) * RETREAT_SECONDS) warpOut(ship, events)
  }
}

/** Everybody is paid. A victory counts for the whole hour, no matter what happens after it. */
function finish(world: World, war: WarState, hasWon: boolean, events: WorldEvent[]): void {
  enterStage(war, hasWon ? 'won' : 'lost', 0, events)
  for (const ship of world.ships) {
    const pilot = world.pilots[ship.id]
    if (!pilot) continue
    const before = pilot.battles[war.system]
    const isFirst = !(before?.hour === war.hour && before.winner === war.side)
    if (isFirst) pilot.battles = { ...pilot.battles, [war.system]: { hour: war.hour, winner: hasWon ? war.side : enemyOf(war.side) } }
    const share = ship.level * (!hasWon ? WAR.defeatShare : isFirst ? 1 : WAR.repeatShare)
    const [xp, money] = [Math.round(WAR.xp * share), Math.round(WAR.carats * share)]
    pilot.money += money
    events.push({ type: 'warPaid', shipId: ship.id, hasWon, isFirst, xp, money })
    giveXp(ship, pilot, xp, events)
  }
}
