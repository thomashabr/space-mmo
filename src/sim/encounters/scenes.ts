import { PLACES, systemOf } from '../atlas.ts'
import { ENCOUNTERS, FLEETS, MAX_LEVEL } from '../config.ts'
import { dropItem } from '../drops.ts'
import { findPocket } from '../fields.ts'
import { findGroup } from '../flotsam/index.ts'
import { addGiantAround } from '../giants.ts'
import { laneBy } from '../lanes.ts'
import { addScaled, clamp, cross, normalize, scale, sub, UP, type Vec3, vec3 } from '../math.ts'
import { random, randomBetween, randomDirection } from '../random.ts'
import { inViewOf, isFree } from '../rush.ts'
import { addSquad } from '../squads.ts'
import { noseOf } from '../targeting.ts'
import { sendConvoy } from '../traffic.ts'
import type { EncounterKind, GroupKind, ShipState, World, WorldEvent } from '../types.ts'
import { enemyOf } from '../war.ts'
import { crewOf } from './clans.ts'

// How every encounter unfolds: first where it is, then who comes.

/** Places somebody would hide something in. */
const HIDEOUTS: readonly GroupKind[] = ['graveyard', 'depot', 'spill', 'clockwork']

const flat = (world: World): Vec3 => {
  const { x, z } = randomDirection(world)
  return normalize(vec3(x, 0, z))
}

/** Where a ship should stop to run into something. Null if anywhere is as good as anywhere else. */
export function spotFor(world: World, kind: EncounterKind, heading: Vec3): Vec3 | null {
  const middle = middleOf(world, kind)
  if (!middle) return null
  const spot = inViewOf(middle, heading, ENCOUNTERS.view)
  return isFree(world.place, spot) ? spot : addScaled(spot, UP, 420)
}

function middleOf(world: World, kind: EncounterKind): Vec3 | null {
  switch (kind) {
    case 'cache':
      return findGroup(world, HIDEOUTS) ?? findGroup(world)
    case 'trap':
      return findGroup(world, HIDEOUTS)
    case 'drift':
      return findGroup(world)
    case 'vein':
      return findPocket(world)
    default:
      return null
  }
}

/** About as strong as the pilot, but never weaker than the system is dangerous. */
function levelFor(world: World, ship: ShipState): number {
  const { danger } = PLACES[world.place]
  return clamp(ship.level, danger, Math.min(MAX_LEVEL, danger + ENCOUNTERS.levelRoom))
}

const ahead = (ship: ShipState, meters: number): Vec3 => addScaled(ship.position, noseOf(ship), meters)

type Scene = (world: World, ship: ShipState, events: WorldEvent[]) => void

/** From any side, and never all from the same one. */
const ambush = (strength: number, extra = 0): Scene => (world, ship, events) => {
  const system = systemOf(world.place)
  const post = addScaled(addScaled(ship.position, flat(world), ENCOUNTERS.pounce), UP, randomBetween(world, -160, 260))
  addSquad(world, { crew: crewOf(system, strength), level: levelFor(world, ship) + extra, post, alerted: true, arrivesIn: 0.5 }, events)
}

function captain(world: World, ship: ShipState, events: WorldEvent[]): void {
  const system = systemOf(world.place)
  const level = levelFor(world, ship)
  const post = addScaled(ahead(ship, ENCOUNTERS.pounce), UP, 120)
  // The squad takes the next number, its first ship the one after that.
  const id = world.nextId + 1
  addSquad(world, { crew: ['condor'], level: level + ENCOUNTERS.captainLevels, post, alerted: true, arrivesIn: 0.8 }, events)
  addSquad(world, { crew: crewOf(system, 0), level, post: addScaled(post, normalize(cross(noseOf(ship), UP)), 220), alerted: true, arrivesIn: 1.6 }, events)
  world.bounty = { shipId: id, clan: system }
}

const convoy = (isHunted: boolean): Scene => (world, ship, events) => {
  const lane = laneBy(world, ahead(ship, 260))
  if (lane) sendConvoy(world, { lane, level: levelFor(world, ship), isHunted, callsign: Math.floor(random(world) * 100) }, events)
}

/** Whoever has hidden something here also watches it. */
function cache(world: World, ship: ShipState, events: WorldEvent[]): void {
  const post = ahead(ship, ENCOUNTERS.view)
  addSquad(world, { crew: crewOf(systemOf(world.place), 0.4), level: levelFor(world, ship), post }, events)
  for (const [item, count] of ENCOUNTERS.treasure) {
    for (let i = 0; i < count; i++) dropItem(world, item, addScaled(post, randomDirection(world), randomBetween(world, 40, 130)), scale(randomDirection(world), 2))
  }
}

/** Two patrols who have just found each other. Somebody has to decide it. */
function skirmish(world: World, ship: ShipState, events: WorldEvent[]): void {
  if (!ship.faction) return
  const level = levelFor(world, ship)
  const side = normalize(cross(noseOf(ship), UP))
  const middle = ahead(ship, 620)
  for (const [faction, aside, size] of [[ship.faction, -1, 2], [enemyOf(ship.faction), 1, 3]] as const) {
    const { frigate, heavy } = FLEETS[faction]
    const post = addScaled(middle, side, aside * 380)
    addSquad(world, { crew: [heavy, ...Array.from({ length: size }, () => frigate)], team: 'navy', faction, level, post, heading: sub(middle, post), arrivesIn: 0.3, visiting: true }, events)
  }
}

const SCENES: Record<EncounterKind, Scene> = {
  ambush: ambush(0.5),
  trap: ambush(0.9),
  captain,
  mayday: convoy(true),
  convoy: convoy(false),
  cache,
  skirmish,
  freighter: (world, ship) => addGiantAround(world, 'marabou', addScaled(ahead(ship, 1900), UP, 200)),
  // These are simply there.
  drift: () => {},
  vein: () => {},
}

export const play = (world: World, ship: ShipState, kind: EncounterKind, events: WorldEvent[]): void => SCENES[kind](world, ship, events)
