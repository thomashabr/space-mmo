import { type GuardSpec, PLACES, systemOf } from './atlas.ts'
import { FLEETS, PATROL } from './config.ts'
import { createBrain } from './fighters.ts'
import { add, addScaled, cross, distance, lookRotation, normalize, rotate, sub, UP, type Vec3, vec3 } from './math.ts'
import { questOf } from './quests.ts'
import { randomDirection } from './random.ts'
import { addShip, isPresent } from './ships.ts'
import { findShip } from './targeting.ts'
import type { Faction, FlyingKind, Team, World, WorldEvent } from './types.ts'
import { hostOf, sideOf } from './war.ts'
import { warpIn, warpOut } from './warp.ts'

interface NewSquad {
  crew: readonly FlyingKind[]
  /** What they circle around as long as nobody disturbs them. */
  post: Vec3
  /** Pirates, unless said otherwise. */
  team?: Exclude<Team, 'player'>
  /** Whom they fight for in the war. */
  faction?: Faction | null
  /** As strong as the place is dangerous, unless said otherwise. */
  level?: number
  /** Which guard of the place it is, null for those who came for a single fight. */
  guard?: number | null
  /** They already know about the player and attack at once. */
  alerted?: boolean
  /** Where their leader is, when it is not at the post. */
  position?: Vec3
  heading?: Vec3
  /** Seconds until they jump in. Without it they have been here all along. */
  arrivesIn?: number
  /** They go back to where they came from once nobody is left to fight. */
  visiting?: boolean
  /** Whom all of them protect. Otherwise a patrol follows its leader. */
  wardId?: number
}

/** Meters between neighbours in a formation. */
const SPACING = 70
/** Seconds between two members of a squad who arrive together. */
const STAGGER = 0.22
/** Where the navy waits for its own pilots: meters ahead of and beside the point where they arrive. */
const WELCOME = { ahead: 230, aside: 170 }

export function addSquad(world: World, squad: NewSquad, events: WorldEvent[]): number {
  const { crew, post, team = 'pirate', faction = null, level = PLACES[world.place].danger, guard = null, alerted = false, arrivesIn, visiting = false } = squad
  const id = world.nextId++
  world.squads.push({ id, guard, visiting, gone: 0 })
  const player = world.ships.find((ship) => ship.team === 'player')
  const position = squad.position ?? post
  const flat = randomDirection(world)
  const heading = squad.heading ?? (alerted && player ? sub(player.position, position) : normalize(vec3(flat.x, 0, flat.z)))
  const turn = lookRotation(heading)
  let wardId = squad.wardId ?? null
  crew.forEach((kind, i) => {
    // A wedge: the leader in front, the others behind on alternating sides.
    const row = Math.ceil(i / 2)
    const offset = vec3((i % 2 ? 1 : -1) * row * SPACING, row * 12, row * SPACING)
    const ship = addShip(world, { kind, team, faction, clan: team === 'pirate' ? systemOf(world.place) : null, level, position: add(position, rotate(turn, offset)), heading })
    world.brains[ship.id] = createBrain(post, id, alerted ? 'approach' : 'patrol', wardId)
    if (team === 'flock') wardId ??= ship.id
    if (arrivesIn !== undefined) warpIn(ship, arrivesIn + i * STAGGER)
  })
  if (alerted && player) events.push({ type: 'enemiesAlerted', squadId: id, kinds: [...crew], faction, preyId: player.id })
  return id
}

/** Whoever stands guard at a post: the navy of the enemy where he rules, pirates everywhere else. */
function garrison(world: World, { crew, post }: GuardSpec): NewSquad {
  const host = hostOf(world)
  if (!host || host === sideOf(world)) return { crew, post }
  const { frigate, heavy } = FLEETS[host]
  return { crew: crew.map((pirate) => (pirate === 'condor' ? heavy : frigate)), post, team: 'navy', faction: host }
}

export function postGuards(world: World, events: WorldEvent[]): void {
  const { arrival, guards } = PLACES[world.place]
  guards.forEach((guard, i) => addSquad(world, { ...garrison(world, guard), guard: i }, events))
  const host = hostOf(world)
  if (!host || host !== sideOf(world) || guards.length === 0) return
  // At home nobody has to face the pirates alone.
  const { frigate } = FLEETS[host]
  const heading = normalize(arrival.heading)
  const post = addScaled(addScaled(arrival.position, heading, WELCOME.ahead), normalize(cross(heading, UP)), WELCOME.aside)
  addSquad(world, { crew: [frigate, frigate], post, heading, team: 'navy', faction: host }, events)
}

/** Somebody was hired to hunt here, so this place must not be empty. */
const isHunted = (world: World): boolean =>
  Object.values(world.pilots).some((pilot) => {
    const goal = questOf(pilot)?.goal
    return goal?.type === 'hunt' && goal.place === world.place
  })

/** Forgets the dead, sends visitors home and new guards once the coast is clear. */
export function stepSquads(world: World, dt: number, events: WorldEvent[]): void {
  world.ships = world.ships.filter((ship) => ship.alive || ship.team === 'player')
  const flying = new Set(world.ships.map((ship) => ship.id))
  for (const id of Object.keys(world.brains).map(Number)) if (!flying.has(id)) delete world.brains[id]
  sendHome(world, events)

  const manned = new Set(Object.values(world.brains).map((brain) => brain.squadId))
  const { guards } = PLACES[world.place]
  const hunted = isHunted(world)
  const wiped = world.squads.filter((squad) => !manned.has(squad.id))
  for (const squad of wiped) {
    squad.gone += dt
    const spec = squad.guard === null ? null : guards[squad.guard]
    if (spec) {
      const watched = world.ships.some((ship) => ship.team === 'player' && isPresent(ship) && distance(ship.position, spec.post) < PATROL.returnRange)
      if (hunted ? squad.gone < PATROL.huntedSeconds : squad.gone < PATROL.returnSeconds || watched) continue
      // Nobody appears out of nothing while somebody is looking.
      addSquad(world, { ...garrison(world, spec), guard: squad.guard, ...(watched && { arrivesIn: 0 }) }, events)
    }
    world.squads = world.squads.filter((other) => other !== squad)
  }
}

/** Visitors leave after a last look around, and an escort leaves with its ward. */
function sendHome(world: World, events: WorldEvent[]): void {
  const visiting = new Set(world.squads.filter((squad) => squad.visiting).map((squad) => squad.id))
  for (const ship of world.ships) {
    const brain = world.brains[ship.id]
    if (!brain || ship.warp || !visiting.has(brain.squadId) || brain.mode !== 'patrol') continue
    if (brain.timer > PATROL.leaveSeconds && !findShip(world, brain.wardId)) warpOut(ship, events)
  }
}

/** A trap: pirates drop in from behind the back of the player. */
export function springAmbush(world: World, victim: Vec3, from: Vec3, crew: readonly FlyingKind[], events: WorldEvent[]): void {
  addSquad(world, { crew, post: addScaled(victim, normalize(from), 1500), alerted: true, arrivesIn: 0 }, events)
}
