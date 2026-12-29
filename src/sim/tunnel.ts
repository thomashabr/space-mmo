import { findLandmark, GATE_RADIUS, type LandmarkSpec, PLACES, systemOf } from './atlas.ts'
import { HYPERJUMP, JUMP, PASSAGE } from './config.ts'
import { inSystem } from './cruise.ts'
import { addScaled, bezier, clamp, distance, dot, lookRotation, normalize, scale, slerp, smoothstep, sub, type Vec3, vec3 } from './math.ts'
import { gateLeadsTo, isGated, lightYearsBetween, roundPlanet, towardsStarOf, wayBetween } from './routes.ts'
import { isPresent } from './ships.ts'
import { noseOf } from './targeting.ts'
import type { JumpState, PlaceId, ShipState, World, WorldEvent } from './types.ts'

// Leaving a star system. A ship rushes away, spends a moment in the tunnel and
// drops out of it near another star. A hyperjump digs the tunnel by itself, a
// gate keeps one open all the time.

/** Speed in the tunnel. Nobody can tell, there is nothing to compare it with. */
const TUNNEL_SPEED = 1400

type Trip = Pick<JumpState, 'from' | 'to'>
const isPassage = ({ from, to }: Trip): boolean => wayBetween(from, to) === 'gate'

/** The gates of closed systems have never gone out. The one in the harbor has to be repaired first. */
export const isGateOpen = (world: World): boolean => gateLeadsTo(world.place) !== null && (isGated(systemOf(world.place)) || world.gate >= 1)

const gateOf = (place: PlaceId): LandmarkSpec => findLandmark(place, 'gate')

/** The direction through the middle of the hoop, whichever side a ship comes from. */
const throughFrom = ({ position, heading }: LandmarkSpec, from: Vec3): Vec3 => {
  const axis = normalize(heading)
  return dot(sub(from, position), axis) > 0 ? scale(axis, -1) : axis
}

/** Direction the nose should take before the rush begins. */
export function tunnelHeading(jump: JumpState): Vec3 {
  const { from, to, departure, origin } = jump
  if (isPassage(jump)) return normalize(sub(gateOf(from).position, departure))
  return roundPlanet(from, inSystem(origin, departure), towardsStarOf(from, to))
}

interface Times {
  approach: number
  tunnel: number
  exit: number
}

function timesOf(trip: Trip): Times {
  if (isPassage(trip)) return { approach: PASSAGE.approachSeconds, tunnel: PASSAGE.tunnelSeconds, exit: PASSAGE.exitSeconds }
  const tunnel = HYPERJUMP.tunnelSeconds + lightYearsBetween(trip.from, trip.to) / HYPERJUMP.lightYearsPerSecond
  return { approach: HYPERJUMP.approachSeconds, tunnel, exit: HYPERJUMP.exitSeconds }
}

export function tunnelSeconds(from: PlaceId, to: PlaceId): number {
  const { approach, tunnel, exit } = timesOf({ from, to })
  return approach + tunnel + exit
}

/** Notices a ship that flies through an open gate by itself. It is in the tunnel at once. */
export function enterGate(world: World, ship: ShipState, dt: number, events: WorldEvent[]): void {
  const to = gateLeadsTo(world.place)
  if (!to || !isPresent(ship) || !isGateOpen(world)) return
  const { position, heading } = gateOf(world.place)
  if (distance(ship.position, position) > GATE_RADIUS) return
  const now = dot(sub(ship.position, position), heading)
  const before = now - dot(ship.velocity, heading) * dt
  if (now * before >= 0) return
  const from = world.place
  ship.rush = null
  ship.jump = {
    phase: 'under way',
    from,
    to,
    age: PASSAGE.approachSeconds,
    seconds: tunnelSeconds(from, to),
    departure: ship.position,
    heading: noseOf(ship),
    origin: world.origin,
  }
  events.push({ type: 'gatePassed', shipId: ship.id, position: ship.position })
}

/** 0 at rest, 1 in the tunnel. A gate has to stay visible, so ships rush towards it at a lower pace. */
export function tunnelPace(jump: JumpState): number {
  const { approach, tunnel, exit } = timesOf(jump)
  const limit = isPassage(jump) ? 0.6 : 1
  if (jump.age < approach) return limit * smoothstep(0.1, 1, jump.age / approach)
  const left = jump.age - approach - tunnel
  return left < 0 ? 1 : limit * (1 - smoothstep(0, 0.8, left / exit))
}

/** How deep in the tunnel the ship is, 0 outside. Both ends of it come quickly. */
export function tunnelDepth(jump: JumpState | null): number {
  if (jump?.phase !== 'under way' || wayBetween(jump.from, jump.to) === 'cruise') return 0
  const { approach, tunnel } = timesOf(jump)
  const inside = jump.age - approach
  return smoothstep(-0.02, 0.22, inside) * (1 - smoothstep(tunnel - 0.22, tunnel + 0.02, inside))
}

/** How much of the way between two stars lies behind the ship, 0..1. */
export function tunnelShare(jump: JumpState): number {
  if (jump.phase !== 'under way') return 0
  const { approach, tunnel } = timesOf(jump)
  return clamp((jump.age - approach) / tunnel, 0, 1)
}

/** A point in space and the direction in which ships fly through it. */
interface Mouth {
  position: Vec3
  heading: Vec3
}

function entranceOf(jump: JumpState): Mouth {
  if (isPassage(jump)) {
    const gate = gateOf(jump.from)
    return { position: gate.position, heading: throughFrom(gate, jump.departure) }
  }
  const heading = tunnelHeading(jump)
  return { position: addScaled(jump.departure, heading, HYPERJUMP.run), heading }
}

/** `run` is the way a ship needs to slow down. */
function exitOf(jump: JumpState): Mouth & { run: number } {
  if (isPassage(jump)) {
    const { position, heading } = gateOf(jump.to)
    return { position, heading: normalize(heading), run: PASSAGE.exitRun }
  }
  const { arrival } = PLACES[jump.to]
  const heading = normalize(arrival.heading)
  return { position: addScaled(arrival.position, heading, -HYPERJUMP.run), heading, run: HYPERJUMP.run }
}

/** Share of a way after which a ship that starts at `speed` arrives in `seconds`, faster and faster. */
const rush = (t: number, length: number, speed: number, seconds: number): number => {
  const steady = Math.min(1, (speed * seconds) / Math.max(length, 1))
  return steady * t + (1 - steady) * t ** 3
}

/** Moves a ship along the whole way. Calls `swap` in the middle of the tunnel, which has to replace the old place by the new one. */
export function stepTunnel(ship: ShipState, jump: JumpState, dt: number, events: WorldEvent[], swap: (to: PlaceId) => void): void {
  const { approach, tunnel, exit: slowing } = timesOf(jump)
  const swapAt = approach + tunnel / 2
  const before = jump.age
  jump.age += dt

  let nose: Vec3
  if (jump.age < swapAt) {
    const { position, heading } = entranceOf(jump)
    if (jump.age < approach) {
      const reach = distance(jump.departure, position)
      const t = rush(jump.age / approach, reach, JUMP.glide, approach)
      const leave = addScaled(jump.departure, jump.heading, reach * 0.35)
      const next = bezier(jump.departure, leave, addScaled(position, heading, -reach * 0.4), position, t)
      nose = normalize(sub(next, ship.position))
      ship.position = next
    } else {
      nose = heading
      if (before < approach && isPassage(jump)) events.push({ type: 'gatePassed', shipId: ship.id, position })
      ship.position = addScaled(position, heading, (jump.age - approach) * TUNNEL_SPEED)
    }
  } else {
    if (before < swapAt) swap(jump.to)
    const { position, heading, run } = exitOf(jump)
    nose = heading
    const inside = approach + tunnel - jump.age
    const way = inside > 0 ? -inside * TUNNEL_SPEED : run * (1 - rush(clamp(1 + inside / slowing, 0, 1), run, JUMP.glide, slowing))
    ship.position = addScaled(position, heading, way)
    if (before < swapAt) {
      // Drawing between the old and the new place would sweep across both.
      ship.lastPosition = ship.position
      ship.orientation = lookRotation(nose)
      ship.lastOrientation = ship.orientation
      events.push({ type: 'placeEntered', shipId: ship.id, place: jump.to })
    }
  }
  ship.orientation = slerp(ship.orientation, lookRotation(nose), 1 - Math.exp(-dt * 7))
  ship.angularVelocity = vec3()
  ship.velocity = scale(noseOf(ship), JUMP.glide)
  if (jump.age < jump.seconds) return
  ship.jump = null
  events.push({ type: 'arrived', shipId: ship.id, place: jump.to })
}
