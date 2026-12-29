import { PLACES } from './atlas.ts'
import { JUMP } from './config.ts'
import { addScaled, bezier, distance, lookRotation, normalize, scale, slerp, smoothstep, sub, UP, type Vec3, vec3 } from './math.ts'
import { roundPlanet } from './routes.ts'
import { noseOf } from './targeting.ts'
import type { JumpState, PlaceId, ShipState, WorldEvent } from './types.ts'

// Travelling between two places of one system. The ship speeds away and follows a
// curve around the star. Halfway, when neither place can be seen, the old one is
// swapped for the new one. There is no loading screen and no teleport: planets
// pass by exactly where the map says they are.

/** The curve rises above the plane of the planets, so it cannot cross one of them on the way. */
const RISE = 0.13

/** Moves a point of a place into its system, where everything is measured in kilometers from the star. */
export const inSystem = (origin: Vec3, local: Vec3): Vec3 => addScaled(origin, local, 0.001)

interface Course {
  start: Vec3
  leave: Vec3
  approach: Vec3
  end: Vec3
}

function courseOf({ from, to, departure, origin }: Pick<JumpState, 'from' | 'to' | 'departure' | 'origin'>): Course {
  const { arrival } = PLACES[to]
  const start = inSystem(origin, departure)
  const end = inSystem(PLACES[to].position, arrival.position)
  const reach = distance(start, end)
  const direct = normalize(addScaled(scale(sub(end, start), 0.3), UP, reach * RISE))
  return {
    start,
    leave: addScaled(start, roundPlanet(from, start, direct), reach * 0.33),
    // Coming in along the heading of the arrival lets the best view of the place swing into the windscreen.
    approach: addScaled(end, normalize(arrival.heading), -reach * 0.3),
    end,
  }
}

const pointOn = ({ start, leave, approach, end }: Course, t: number): Vec3 => bezier(start, leave, approach, end, t)

/** Speeds up and slows down so strongly that the middle of the way is over in a moment. */
const progressAt = ({ age, seconds }: JumpState): number => {
  const t = smoothstep(0, 1, age / seconds)
  return t * t * (3 - 2 * t)
}

export const cruiseSeconds = (origin: Vec3, to: PlaceId): number =>
  JUMP.baseSeconds + distance(origin, PLACES[to].position) / JUMP.kilometersPerSecond

/** Direction in which the ship leaves. */
export function cruiseHeading(jump: JumpState): Vec3 {
  const { start, leave } = courseOf(jump)
  return normalize(sub(leave, start))
}

/** Where in the system a ship is on its way. */
export const cruisePosition = (jump: JumpState): Vec3 => pointOn(courseOf(jump), progressAt(jump))

/** 0 at rest, 1 in the fastest part. */
export function cruisePace({ age, seconds }: JumpState): number {
  const t = age / seconds
  return smoothstep(0, 0.3, t) * (1 - smoothstep(0.72, 0.98, t))
}

/** Steep, so that the first and the last meters take as long as normal flight. */
const runAt = (share: number): number => JUMP.run * share ** 5

/** Moves a ship along the curve. Calls `swap` halfway, which has to replace the old place by the new one. */
export function stepCruise(ship: ShipState, jump: JumpState, dt: number, events: WorldEvent[], swap: (to: PlaceId) => void): void {
  const before = jump.age / jump.seconds
  jump.age += dt
  const t = Math.min(1, jump.age / jump.seconds)
  const { arrival } = PLACES[jump.to]
  const progress = progressAt(jump)
  const course = courseOf(jump)
  const ahead = progress < 0.995 ? sub(pointOn(course, progress + 0.004), pointOn(course, progress)) : arrival.heading
  const nose = t < 0.12 ? jump.heading : normalize(ahead)
  // Free flight and the curve meet at an angle, the ship leans from one into the other.
  ship.orientation = slerp(ship.orientation, lookRotation(nose), 1 - Math.exp(-dt * (t > 0.8 ? 9 : 3.5)))
  ship.angularVelocity = vec3()
  ship.velocity = scale(noseOf(ship), JUMP.glide)

  if (t < 0.5) {
    ship.position = addScaled(jump.departure, jump.heading, JUMP.glide * jump.age + runAt(t * 2))
    return
  }
  const approaching = normalize(arrival.heading)
  const rest = (1 - t) * jump.seconds
  ship.position = addScaled(arrival.position, approaching, -JUMP.glide * rest - runAt((1 - t) * 2))
  if (before < 0.5) {
    swap(jump.to)
    // Drawing between the old and the new place would sweep across both.
    ship.lastPosition = ship.position
    events.push({ type: 'placeEntered', shipId: ship.id, place: jump.to })
  }
  if (t < 1) return
  ship.jump = null
  ship.orientation = lookRotation(arrival.heading)
  ship.velocity = scale(approaching, JUMP.glide)
  events.push({ type: 'arrived', shipId: ship.id, place: jump.to })
}
