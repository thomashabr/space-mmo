import { PLACES } from './atlas.ts'
import { FLEETS, WAR } from './config.ts'
import { giveXp } from './experience.ts'
import { addGiant, escape } from './giants.ts'
import { add, addScaled, cross, mix, normalize, scale, sub, UP, type Vec3, vec3 } from './math.ts'
import { randomBetween, randomDirection } from './random.ts'
import { addSquad } from './squads.ts'
import type { Faction, FlagshipKind, GiantState, WarStage, WarshipKind, WarState, World, WorldEvent } from './types.ts'
import { battleAt, enemyOf, sideOf } from './war.ts'
import { warpOut } from './warp.ts'

// The battle for a system. Both fleets fight until one of them has the upper hand. Then
// the shield of the other flagship breaks, and a single pilot can bring it down.

export const FLAGSHIPS: Record<Faction, FlagshipKind> = { vela: 'meridian', mara: 'hunger' }

interface Berth {
  /** Meters ahead of, to the right of and above the point where pilots arrive. */
  ahead: number
  right: number
  up: number
}

/** Pilots come in beside the battle: their own flagship on the left, the other one on the right and everybody else in between. */
const BERTHS: Record<'ours' | 'theirs', Berth> = {
  ours: { ahead: 2150, right: -1080, up: 330 },
  theirs: { ahead: 2050, right: 1180, up: 0 },
}
/** How far a flagship turns its nose from the enemy towards the pilots. The Hunger shows them its mouth, the Meridian its city. */
const STANCE: Record<FlagshipKind, number> = { meridian: -0.5, hunger: 0.4 }
/** Where a wing arrives: meters from its flagship towards the enemy, and how far apart the wings are. */
const ARRIVAL = { ahead: 300, spread: 700 }
/** Meters around the middle in which the battle is on when a pilot arrives. */
const MELEE = 800
/** Somebody always flies beside the pilots when they come in. */
const ESCORT: Berth = { ahead: 260, right: -130, up: 10 }
/** Seconds in which one ship of a beaten fleet after another jumps away. */
const RETREAT_SECONDS = 2.6

const isHeavy = (kind: string): boolean => Object.values(FLEETS).some(({ heavy }) => heavy === kind)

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
    salvoIn: 7,
  }
  const enemy = enemyOf(side)
  const [here, there] = [berth(world, BERTHS.ours), berth(world, BERTHS.theirs)]
  moor(world, side, here, there)
  moor(world, enemy, there, here)
  const middle = middleOf(world)
  for (const faction of [side, enemy]) {
    const { frigates, heavies } = fleetOf(world.war, faction)
    const wings: Wing[] = Array.from({ length: heavies }, () => ['heavy', 'frigate'])
    for (let i = heavies; i < frigates; i += 2) wings.push(['frigate', 'frigate'])
    for (const [i, wing] of wings.entries()) {
      const offset = randomDirection(world)
      const position = faction === side && i === heavies ? berth(world, ESCORT) : add(middle, vec3(offset.x * MELEE, offset.y * MELEE * 0.35, offset.z * MELEE))
      sendWing(world, faction, wing, position, events)
    }
  }
}

function berth(world: World, { ahead, right, up }: Berth): Vec3 {
  const { position, heading } = PLACES[world.place].arrival
  const forward = normalize(vec3(heading.x, 0, heading.z))
  return add(addScaled(addScaled(position, forward, ahead), cross(forward, UP), right), scale(UP, up))
}

function moor(world: World, faction: Faction, position: Vec3, enemy: Vec3): void {
  const kind = FLAGSHIPS[faction]
  const pilots = PLACES[world.place].arrival.position
  const flat = (to: Vec3): Vec3 => normalize(vec3(to.x - position.x, 0, to.z - position.z))
  addGiant(world, { kind, faction, position, heading: addScaled(flat(enemy), flat(pilots), STANCE[kind]), level: strengthOf(world) })
}

/** Fleets are as strong as the pilots who fight with them, so everybody can join on the first day. */
const strengthOf = (world: World): number => Math.max(2, ...world.ships.filter((ship) => ship.team === 'player').map((ship) => ship.level))

/** How many ships of a side fight at the same time. Once the line of the enemy is broken, few of them still come to help. */
function fleetOf({ side, stage }: WarState, faction: Faction): { frigates: number; heavies: number } {
  const { frigates, heavies } = WAR.fleets[faction]
  return stage === 'breach' && faction !== side ? { frigates: Math.ceil(frigates / 2), heavies: 1 } : { frigates, heavies }
}

const flagshipOf = (world: World, faction: Faction): GiantState | undefined => world.giants.find((giant) => giant.faction === faction)

/** Halfway between the flagships and a little above their decks. */
function middleOf(world: World): Vec3 {
  const [here, there] = [berth(world, BERTHS.ours), berth(world, BERTHS.theirs)]
  return vec3(mix(here.x, there.x, 0.5), mix(here.y, there.y, 0.5) + 160, mix(here.z, there.z, 0.5))
}

/** A few ships that fly together, the leader first. */
type Wing = ('frigate' | 'heavy')[]

/** Without `arrivesIn` they have been in the middle of it all along. */
function sendWing(world: World, faction: Faction, wing: Wing, position: Vec3, events: WorldEvent[], arrivesIn?: number): void {
  const post = middleOf(world)
  const crew = wing.map((size): WarshipKind => FLEETS[faction][size])
  addSquad(world, { crew, post, team: 'navy', faction, level: strengthOf(world), position, heading: sub(post, position), arrivesIn }, events)
}

/** Fresh ships jump in above the bow of their flagship. */
function sendReserves(world: World, faction: Faction, wing: Wing, events: WorldEvent[]): void {
  const flagship = flagshipOf(world, faction)
  if (!flagship) return
  const { x, y, z } = randomDirection(world)
  const bow = addScaled(flagship.position, normalize(sub(middleOf(world), flagship.position)), ARRIVAL.ahead)
  sendWing(world, faction, wing, add(bow, vec3(x * ARRIVAL.spread, 180 + Math.abs(y) * ARRIVAL.spread * 0.5, z * ARRIVAL.spread)), events, 0)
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
