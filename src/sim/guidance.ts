import { findLandmark, PLACES } from './atlas.ts'
import { piecesLeft } from './fields.ts'
import { distance, normalize, sub, type Vec3 } from './math.ts'
import { isGun, isSealed, partsOf } from './mounts.ts'
import { isRelic } from './pilot.ts'
import { lightYearsBetween, nextStop, towardsStarOf, wayBetween } from './routes.ts'
import { isPresent } from './ships.ts'
import { isEnemyOf } from './sides.ts'
import { distanceTo, systemPosition } from './travel.ts'
import type { Goal, Item, PlaceId, ShipState, World } from './types.ts'
import { enemyOf } from './war.ts'

/** Where a pilot should go next to finish the current quest. */
export type Guide =
  /** Something in the same place. Distance in meters. */
  | { type: 'spot'; position: Vec3; distance: number }
  /** The gate that leads to this place. Distance in meters. */
  | { type: 'gate'; place: PlaceId; position: Vec3; distance: number }
  /** Somewhere else in the system. Distance in kilometers. */
  | { type: 'place'; place: PlaceId; direction: Vec3; distance: number }
  /** At another star. Distance in thousands of light years. */
  | { type: 'star'; place: PlaceId; direction: Vec3; distance: number }

/** Loose pieces further away than this are not worth turning around for. */
const PICKUP_RANGE = 700

interface Spot {
  position: Vec3
  distance: number
}

function nearest(from: Vec3, spots: readonly { position: Vec3; radius?: number }[]): Spot | null {
  let best: Spot | null = null
  for (const { position, radius = 0 } of spots) {
    const range = Math.max(0, distance(from, position) - radius)
    if (!best || range < best.distance) best = { position, distance: range }
  }
  return best
}

/** Generators as long as they cover the heart, then the heart itself. */
function weakSpot(world: World, ship: ShipState): Spot | null {
  const giant = world.giants.find(({ phase, faction }) => !faction && phase !== 'dying')
  return giant ? openPart(world, ship, giant.id) : null
}

/** The closest part of a giant that can be hurt right now. */
const openPart = (world: World, ship: ShipState, giantId: number): Spot | null =>
  nearest(ship.position, partsOf(world, giantId).filter((part) => part.alive && !isGun(part) && !isSealed(world, part)))

/** Whoever the commander has just talked about. */
const orderSpot = (world: World, ship: ShipState, shipIds: readonly number[]): Spot | null =>
  nearest(ship.position, world.ships.filter((other) => other.alive && shipIds.includes(other.id)))

/** In a battle the current order matters, and in the end the flagship of the others, once its shield is down. */
export function battleGuide(world: World, ship: ShipState): Guide | null {
  const { war } = world
  if (war?.order) {
    const spot = orderSpot(world, ship, war.order.shipIds)
    return spot && { type: 'spot', ...spot }
  }
  if (war?.stage !== 'breach') return null
  const flagship = world.giants.find(({ faction, phase }) => faction === enemyOf(war.side) && phase === 'fight')
  const spot = flagship ? openPart(world, ship, flagship.id) : null
  return spot && { type: 'spot', ...spot }
}

function sourceOf(world: World, ship: ShipState, item: Item): Spot | null {
  const loose = nearest(ship.position, world.drops.filter((drop) => drop.item === item))
  if (loose && (isRelic(item) || loose.distance < PICKUP_RANGE)) return loose
  if (item === 'core') return nearest(ship.position, [findLandmark('edge', 'wreck')])
  if (item === 'spark') return weakSpot(world, ship)
  return nearest(ship.position, world.rocks.filter((rock) => rock.ore === item && piecesLeft(world, rock) > 0))
}

function spotOf(world: World, ship: ShipState, goal: Goal): Spot | null {
  switch (goal.type) {
    case 'reach':
      return nearest(ship.position, [findLandmark(goal.place, goal.landmark)])
    case 'relight':
      return nearest(ship.position, [findLandmark(goal.place, 'gate')])
    case 'gather':
      return sourceOf(world, ship, goal.item)
    case 'giant':
      return weakSpot(world, ship)
    // The bird in any of his shapes, and in the end what he leaves behind.
    case 'raid':
      return world.raid && nearest(ship.position, [world.raid.egg ?? world.raid])
    case 'hunt':
      return nearest(ship.position, world.ships.filter((other) => isPresent(other) && isEnemyOf(ship.faction, other) && world.brains[other.id]))
  }
}

export function guideOf(world: World, ship: ShipState, goal: Goal): Guide | null {
  if (goal.place === world.place) {
    const spot = spotOf(world, ship, goal)
    return spot && { type: 'spot', ...spot }
  }
  const place = nextStop(world.place, goal.place)
  switch (wayBetween(world.place, place)) {
    case 'cruise':
      return { type: 'place', place, direction: normalize(sub(PLACES[place].position, systemPosition(world, ship))), distance: distanceTo(world, ship, place) }
    case 'hyperjump':
      return { type: 'star', place, direction: towardsStarOf(world.place, place), distance: lightYearsBetween(world.place, place) }
    case 'gate': {
      const { position } = findLandmark(world.place, 'gate')
      return { type: 'gate', place, position, distance: distance(ship.position, position) }
    }
  }
}
