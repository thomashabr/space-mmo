import { PLACES } from './atlas.ts'
import { FLEETS } from './config.ts'
import { add, addScaled, cross, mixVec, normalize, scale, UP, type Vec3, vec3 } from './math.ts'
import { isPresent } from './ships.ts'
import type { Faction, GiantState, World } from './types.ts'
import { enemyOf } from './war.ts'

// Where everything stands in a battle. Pilots come in between the two flagships, and from
// then on the fight goes wherever they go. Nobody has to fly after a war.

export interface Berth {
  /** Meters ahead of, to the right of and above the point where pilots arrive. */
  ahead: number
  right: number
  up: number
}

/** Their own flagship on the left, the other one on the right. */
const BERTHS: Record<'ours' | 'theirs', Berth> = {
  ours: { ahead: 1650, right: -1060, up: 300 },
  theirs: { ahead: 1600, right: 1140, up: 0 },
}
/** Where the fleets are at each other's throats when somebody comes in. */
export const MELEE: Berth = { ahead: 640, right: 0, up: 50 }
/** How much the pilot draws the fight away from the line between the flagships, 0..1. */
const PULL = 0.75

export function berth(world: World, { ahead, right, up }: Berth): Vec3 {
  const { position, heading } = PLACES[world.place].arrival
  const forward = normalize(vec3(heading.x, 0, heading.z))
  return add(addScaled(addScaled(position, forward, ahead), cross(forward, UP), right), scale(UP, up))
}

/** Where the flagship of a side holds its position. */
export const mooringOf = (world: World, faction: Faction): Vec3 => berth(world, BERTHS[faction === world.war?.side ? 'ours' : 'theirs'])

export const flagshipOf = (world: World, faction: Faction): GiantState | undefined => world.giants.find((giant) => giant.faction === faction)

/** Halfway between the flagships and a little above their decks. */
export const lineOf = (world: World): Vec3 => add(mixVec(berth(world, BERTHS.ours), berth(world, BERTHS.theirs), 0.5), vec3(0, 120, 0))

/** Where the fighting is right now. */
export function frontOf(world: World): Vec3 {
  const pilot = world.ships.find((ship) => ship.team === 'player' && isPresent(ship))
  return pilot ? mixVec(lineOf(world), pilot.position, PULL) : berth(world, MELEE)
}

/** Fleets are as strong as the pilots who fight with them, so everybody can join on the first day. */
export const strengthOf = (world: World): number => Math.max(2, ...world.ships.filter((ship) => ship.team === 'player').map((ship) => ship.level))

export const isHeavy = (kind: string): boolean => Object.values(FLEETS).some(({ heavy }) => heavy === kind)

/** On the way from the flagship of a side to the front, `short` meters before it. */
export function approachTo(world: World, faction: Faction, short: number): Vec3 {
  const front = frontOf(world)
  const from = mooringOf(world, faction)
  return addScaled(front, normalize(vec3(from.x - front.x, from.y - front.y, from.z - front.z)), short)
}

export const rivalOf = (world: World): Faction | null => world.war && enemyOf(world.war.side)
