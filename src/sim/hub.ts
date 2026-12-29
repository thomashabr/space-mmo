// The Chandelier, the city in the middle of everything. Pilots start here, and whoever
// flies into its dock can trade, build and equip a ship.

import { findLandmark } from './atlas.ts'
import { HUB_RULES, ORE_PRICES } from './config.ts'
import { DOCK } from './landmarks/city.ts'
import { add, distance, lookRotation, rotate, type Vec3, vec3 } from './math.ts'
import { isPresent } from './ships.ts'
import { ORES } from './shop.ts'
import type { NamedPlace, PilotInput, Prices, ShipState, World, WorldEvent } from './types.ts'

export const HUB: NamedPlace = 'chandelier'

const { position, heading } = findLandmark(HUB, 'city')
/** The middle of the ring at the end of the jetty. */
export const DOCK_SPOT: Vec3 = add(position, rotate(lookRotation(heading), vec3(0, DOCK.height, DOCK.to)))

/** Where a ship lies while its pilot is in the city. Far enough out to see all of it, and with nothing but space ahead. */
const BERTH = { position: add(position, vec3(-3500, 500, 10500)), orientation: lookRotation(vec3(-0.22, 0.02, -1)) }

export function moor(ship: ShipState): void {
  const { position: spot, orientation } = BERTH
  Object.assign(ship, { position: spot, lastPosition: spot, orientation, lastOrientation: orientation, velocity: vec3(), angularVelocity: vec3(), rush: null, sight: null })
}

/** The city needs everything all the time and pays well for it, only now and then a station pays more. */
export const HUB_PRICES = Object.fromEntries(ORES.map((ore) => [ore, Math.round(ORE_PRICES[ore] * HUB_RULES.priceRate)])) as Prices

export const isAtHub = (world: World): boolean => world.place === HUB

/** Whether somebody is close enough to call the harbor master. */
export const canDock = (world: World, ship: ShipState): boolean =>
  isAtHub(world) && isPresent(ship) && !ship.jump && !ship.rush && distance(ship.position, DOCK_SPOT) < HUB_RULES.callRange

/** Through the ring, or by a call from nearby. */
export function stepDocking(world: World, inputs: ReadonlyMap<number, PilotInput>, events: WorldEvent[]): void {
  if (!isAtHub(world)) return
  for (const ship of world.ships) {
    if (!world.pilots[ship.id] || !canDock(world, ship)) continue
    const isThrough = distance(ship.position, DOCK_SPOT) < DOCK.ring * 0.9
    if (isThrough || inputs.get(ship.id)?.trade) events.push({ type: 'docked', shipId: ship.id })
  }
}

