import { lightYears, PLACES, PLANETS, systemOf, towardsSystem } from './atlas.ts'
import { add, addScaled, angleBetween, cross, dot, lengthOf, normalize, scale, sub, UP, type Vec3 } from './math.ts'
import type { PlaceId, SystemId } from './types.ts'

// How to get from anywhere to anywhere. Places of one system are connected by a
// cruise, stars by a hyperjump, and where no drive works there has to be a gate.

export type Way = 'cruise' | 'hyperjump' | 'gate'

/** Systems nobody can jump into. A pair of gates joins the place inside with one outside. */
const GATEWAYS: Partial<Record<SystemId, { inside: PlaceId; outside: PlaceId }>> = {
  maw: { inside: 'graveyard', outside: 'harbor' },
}

export const isGated = (system: SystemId): boolean => system in GATEWAYS

export function wayBetween(from: PlaceId, to: PlaceId): Way {
  const [here, there] = [systemOf(from), systemOf(to)]
  if (here === there) return 'cruise'
  return isGated(here) || isGated(there) ? 'gate' : 'hyperjump'
}

/** Where a ship can go right now to get closer to its destination. */
export function nextStop(from: PlaceId, to: PlaceId): PlaceId {
  const [here, there] = [systemOf(from), systemOf(to)]
  if (here === there) return to
  const exit = GATEWAYS[here]
  if (exit) return exit.outside
  const entry = GATEWAYS[there]
  if (!entry) return to
  return from === entry.outside ? entry.inside : entry.outside
}

/** The far end of the gate in this place. */
export function gateLeadsTo(place: PlaceId): PlaceId | null {
  for (const { inside, outside } of Object.values(GATEWAYS)) {
    if (place === inside) return outside
    if (place === outside) return inside
  }
  return null
}

/** Radians between a course and the edge of the planet a ship starts from. */
const CLEARANCE = 0.5

/** With a planet in the way the ship first passes it at a safe distance, which is also the prettier route. */
export function roundPlanet(place: PlaceId, start: Vec3, direction: Vec3): Vec3 {
  const { planet } = PLACES[place]
  if (!planet) return direction
  const { position, radius } = PLANETS[planet]
  const offset = sub(position, start)
  const towards = normalize(offset)
  const needed = Math.asin(Math.min(1, radius / lengthOf(offset))) + CLEARANCE
  if (angleBetween(direction, towards) >= needed) return direction
  const sideways = addScaled(direction, towards, -dot(direction, towards))
  const away = lengthOf(sideways) > 0.02 ? normalize(sideways) : normalize(cross(towards, cross(UP, towards)))
  return add(scale(towards, Math.cos(needed)), scale(away, Math.sin(needed)))
}

/** A hyperjump begins with the nose towards the other star, which really shines there in the sky. */
export const towardsStarOf = (from: PlaceId, to: PlaceId): Vec3 => towardsSystem(systemOf(from), systemOf(to))

/** Thousands of light years between two places. */
export const lightYearsBetween = (from: PlaceId, to: PlaceId): number => lightYears(systemOf(from), systemOf(to))
