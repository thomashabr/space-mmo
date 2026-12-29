import { PLACES } from './atlas.ts'
import { JUMP } from './config.ts'
import { cruiseHeading, cruisePace, cruisePosition, cruiseSeconds, inSystem, stepCruise } from './cruise.ts'
import { idleInput, steerTowards, throttleFor } from './flight.ts'
import { angleBetween, distance, type Vec3 } from './math.ts'
import { nextStop, wayBetween } from './routes.ts'
import { rushPace } from './rush.ts'
import { specOf } from './ships.ts'
import { noseOf } from './targeting.ts'
import { isGateOpen, stepTunnel, tunnelHeading, tunnelPace, tunnelSeconds } from './tunnel.ts'
import type { JumpState, PilotInput, PlaceId, ShipState, World, WorldEvent } from './types.ts'

// Everything a journey has in common, no matter how far it leads: asking for it,
// turning the ship and sending it on its way.

const isCruise = ({ from, to }: JumpState): boolean => wayBetween(from, to) === 'cruise'

/** Position of a ship in the whole system, in kilometers from the star. */
export function systemPosition(world: World, ship: ShipState): Vec3 {
  const { jump } = ship
  return jump?.phase === 'under way' && isCruise(jump) ? cruisePosition(jump) : inSystem(world.origin, ship.position)
}

/** 0 at rest, 1 in the fastest part of a journey. */
export function travelPace({ jump, rush }: ShipState): number {
  if (rush) return rushPace(rush)
  if (jump?.phase !== 'under way') return 0
  return isCruise(jump) ? cruisePace(jump) : tunnelPace(jump)
}

/** Kilometers a ship still has to go to a place of the same system. */
export const distanceTo = (world: World, ship: ShipState, place: PlaceId): number => distance(systemPosition(world, ship), PLACES[place].position)

/** Direction the nose has to take before the ship can leave. */
export const headingOf = (jump: JumpState): Vec3 => (isCruise(jump) ? cruiseHeading(jump) : tunnelHeading(jump))

/** How far the preparation of a jump is, 0..1. The nose has to turn and the drive has to charge. */
export function readiness(ship: ShipState): number {
  if (!ship.jump) return 0
  const { age } = ship.jump
  const turned = 1 - Math.max(0, angleBetween(noseOf(ship), headingOf(ship.jump)) - JUMP.alignedAngle) / Math.PI
  return Math.min(turned, Math.max(age / JUMP.minAlignSeconds, age / JUMP.maxAlignSeconds), 1)
}

/** Starts a journey, or calls it off when the pilot changes their mind while the ship is still turning. */
export function requestJump(world: World, ship: ShipState, destination: PlaceId, events: WorldEvent[]): void {
  const from = world.place
  const to = nextStop(from, destination)
  if (ship.jump?.phase === 'under way' || to === from || ship.rush?.phase === 'leave' || ship.rush?.phase === 'stop') return
  if (ship.jump?.to === to) {
    ship.jump = null
    events.push({ type: 'jumpCancelled', shipId: ship.id })
    return
  }
  const way = wayBetween(from, to)
  if (way === 'gate' && !isGateOpen(world)) return
  ship.jump = {
    phase: 'align',
    from,
    to,
    age: 0,
    seconds: way === 'cruise' ? cruiseSeconds(world.origin, to) : tunnelSeconds(from, to),
    departure: ship.position,
    heading: noseOf(ship),
    origin: world.origin,
  }
  ship.rush = null
  events.push({ type: 'jumpStarted', shipId: ship.id, to })
}

/** While the drive charges, the autopilot turns the ship. The pilot may keep shooting. */
export function alignForJump(ship: ShipState, input: PilotInput, dt: number, events: WorldEvent[]): PilotInput {
  const { jump } = ship
  if (jump?.phase !== 'align') return input
  jump.age += dt
  jump.departure = ship.position
  const heading = headingOf(jump)
  const aligned = angleBetween(noseOf(ship), heading) < JUMP.alignedAngle
  if ((aligned && jump.age > JUMP.minAlignSeconds) || jump.age > JUMP.maxAlignSeconds) {
    ship.jump = { ...jump, phase: 'under way', age: 0, heading: noseOf(ship) }
    events.push({ type: 'jumpLaunched', shipId: ship.id, to: jump.to })
  }
  const { fire, missile, aimAssist } = input
  return { ...idleInput(), ...steerTowards(ship, heading, 3), throttle: throttleFor(specOf(ship), JUMP.glide), fire, missile, aimAssist }
}

/** Moves a ship that is under way. `swap` has to replace the old place by the new one. */
export function stepJump(ship: ShipState, jump: JumpState, dt: number, events: WorldEvent[], swap: (to: PlaceId) => void): void {
  Object.assign(ship, { boosting: false, targetId: null, lock: 0, depositId: null, beam: null })
  const step = isCruise(jump) ? stepCruise : stepTunnel
  step(ship, jump, dt, events, swap)
}
