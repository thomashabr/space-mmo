import { isOpen, openIn, PLACES, PLANETS, SYSTEMS, systemOf } from './atlas.ts'
import { JUMP, RUSH } from './config.ts'
import { cruiseSeconds } from './cruise.ts'
import { crowdAt } from './cells.ts'
import { rocksInReach } from './fields.ts'
import { add, addScaled, angleBetween, clamp, cross, damp, distance, dot, lengthOf, lookRotation, normalize, RIGHT, rotate, scale, slerp, smoothstep, sub, UP, type Vec3, vec3 } from './math.ts'
import { randomBetween } from './random.ts'
import { noseOf } from './targeting.ts'
import type { PilotInput, PlaceId, PlanetId, Rush, ShipState, SystemId, World, WorldEvent } from './types.ts'
import { isDeserted } from './war.ts'

// Free flight between the places of a system. The pilot looks somewhere and the ship
// rushes there, a hundred kilometers and more every second. While it does, the ship
// itself rests high above an empty field, and its place moves through the system.

/** Far above the plane of every field, where nothing ever floats. */
const ALOFT = vec3(0, 30_000, 0)

/** Kilometers from the star to the outermost place or planet of a system. */
const extents = new Map<SystemId, number>()
export function extentOf(system: SystemId): number {
  let extent = extents.get(system)
  if (extent === undefined) {
    const { planets, places } = SYSTEMS[system]
    extent = Math.max(...planets.map((id) => lengthOf(PLANETS[id].position)), ...places.map((id) => lengthOf(PLACES[id].position)))
    extents.set(system, extent)
  }
  return extent
}

export const isRushing = (ship: ShipState): boolean => ship.rush !== null && ship.rush.phase !== 'charge'

/** Position of a ship in its system, wherever its place is right now. */
const whereIs = (world: World, ship: ShipState): Vec3 => addScaled(world.origin, ship.position, 0.001)

/** Moves the place under a ship that stays where it is in the system. */
function shift(world: World, ship: ShipState, position: Vec3): void {
  world.origin = addScaled(whereIs(world, ship), position, -0.001)
  world.lastOrigin = world.origin
  ship.position = ship.lastPosition = position
}

/** 0 at rest, 1 when nothing nearby can be made out any more. */
export function rushPace(rush: Rush | null): number {
  switch (rush?.phase) {
    case 'leave':
      return RUSH.pace * smoothstep(0, 1, rush.age / RUSH.leaveSeconds)
    case 'fly':
      return RUSH.pace
    case 'stop':
      return RUSH.pace * (1 - smoothstep(0, 0.9, rush.age / RUSH.stopSeconds))
    default:
      return 0
  }
}

/** Steep, so that the first and the last meters take as long as normal flight. */
const runAt = (share: number): number => JUMP.run * share ** 5

/** Sets off, thinks better of it, or stops, whatever makes sense right now. */
export function requestRush(ship: ShipState, events: WorldEvent[]): void {
  const { rush, jump } = ship
  if (jump?.phase === 'under way') return
  if (!rush) {
    ship.jump = null
    ship.rush = { phase: 'charge', age: 0, speed: 0, isStopping: false, anchor: ship.position, heading: noseOf(ship) }
    events.push({ type: 'rushStarted', shipId: ship.id })
  } else if (rush.phase === 'charge') {
    ship.rush = null
    events.push({ type: 'rushCancelled', shipId: ship.id })
  } else if (rush.phase === 'fly') rush.isStopping = true
}

/** Counts down while the ship still flies and fights as usual. */
export function chargeRush(ship: ShipState, dt: number, events: WorldEvent[]): void {
  const { rush } = ship
  if (rush?.phase !== 'charge') return
  rush.age += dt
  if (rush.age < RUSH.chargeSeconds) return
  ship.rush = { ...rush, phase: 'leave', age: 0, anchor: ship.position, heading: noseOf(ship) }
  events.push({ type: 'rushLaunched', shipId: ship.id })
}

/** Something one could run into, and how many kilometers are left. */
interface Obstacle {
  gap: number
  radius: number
  middle: Vec3
}

function obstacleAt(world: World): Obstacle {
  const { planets, starRadius } = SYSTEMS[systemOf(world.place)]
  let closest = { gap: lengthOf(world.origin) - starRadius, radius: starRadius, middle: vec3() }
  for (const id of planets) {
    const { position, radius } = PLANETS[id]
    const gap = distance(world.origin, position) - radius
    if (gap < closest.gap) closest = { gap, radius, middle: position }
  }
  return closest
}

/** A place with a name right in front of the ship. */
function placeAhead(world: World, nose: Vec3): PlaceId | null {
  const here = SYSTEMS[systemOf(world.place)].places.filter((id) => !isDeserted(id, world.now) && !PLACES[id].lair)
  const aside = (id: PlaceId): number => angleBetween(nose, sub(PLACES[id].position, world.origin))
  const gap = (id: PlaceId): number => distance(PLACES[id].position, world.origin)
  // Nobody can hit a place exactly from up close, so there it is enough to fly roughly towards it.
  const reach = (id: PlaceId): number => RUSH.catchAngle * Math.min(6, (RUSH.catchRange * 1.6) / Math.max(gap(id), 1))
  return here.filter((id) => gap(id) < RUSH.catchRange && aside(id) < reach(id)).toSorted((a, b) => aside(a) - aside(b))[0] ?? null
}

interface Journey {
  /** Replaces the place around the ship. */
  enter: (place: PlaceId, origin: Vec3) => void
  /** Where to stop, if something waits there. In the meters of the open. */
  findSpot: (heading: Vec3) => Vec3 | null
  /** Something holds on to the ship. */
  isCaught: () => boolean
}

export function stepRush(world: World, ship: ShipState, input: PilotInput, dt: number, events: WorldEvent[], journey: Journey): void {
  const { rush } = ship
  if (!rush) return
  rush.age += dt
  world.lastOrigin = world.origin
  Object.assign(ship, { boosting: false, targetId: null, lock: 0, depositId: null, beam: null, angularVelocity: vec3() })
  switch (rush.phase) {
    case 'leave':
      leave(world, ship, rush, events, journey)
      break
    case 'fly':
      flyOn(world, ship, rush, input, dt, events, journey)
      break
    case 'stop':
      comeToRest(ship, rush, events)
      break
    case 'charge':
      break
  }
}

function leave(world: World, ship: ShipState, rush: Rush, events: WorldEvent[], { enter }: Journey): void {
  ship.position = addScaled(rush.anchor, rush.heading, JUMP.glide * rush.age + runAt(Math.min(1, rush.age / RUSH.leaveSeconds)))
  ship.velocity = scale(rush.heading, JUMP.glide)
  if (rush.age < RUSH.leaveSeconds) return
  const place = openIn(systemOf(world.place))
  enter(place, whereIs(world, { ...ship, position: rush.anchor }))
  ship.position = vec3()
  shift(world, ship, ALOFT)
  ship.rush = { ...rush, phase: 'fly', age: 0, speed: RUSH.slowest }
  events.push({ type: 'placeEntered', shipId: ship.id, place })
}

/** Bends a course that would end in a planet so far that it leads past it. */
function passBy(from: Vec3, course: Vec3, { gap, radius, middle }: Obstacle): Vec3 {
  const way = sub(middle, from)
  const along = dot(way, course)
  if (along <= 0 || gap > radius * RUSH.foresight) return course
  const aside = sub(scale(course, along), way)
  const room = radius * (1 + RUSH.closest) * 1.12
  if (lengthOf(aside) > room) return course
  // Straight at its middle every side is as good as any other.
  const outward = lengthOf(aside) > radius * 0.01 ? normalize(aside) : normalize(cross(course, cross(UP, course)))
  return normalize(sub(addScaled(middle, outward, room), from))
}

/** The nose follows the look, and the ship leans into the turn like a much smaller one. */
function steer(ship: ShipState, wanted: Vec3, dt: number): Vec3 {
  const side = rotate(ship.orientation, RIGHT)
  const lean = clamp(dot(normalize(wanted), side), -0.6, 0.6)
  const up = normalize(addScaled(UP, normalize(cross(wanted, UP)), lean))
  ship.orientation = slerp(ship.orientation, lookRotation(wanted, up), 1 - Math.exp(-RUSH.turnRate * dt))
  return noseOf(ship)
}

/** Kilometers to the place the ship is heading for. It slows down before it, otherwise it would only ever fly circles around it. */
function goalGap(world: World, nose: Vec3): number {
  const gaps = SYSTEMS[systemOf(world.place)].places.map((id) => {
    const way = sub(PLACES[id].position, world.origin)
    return angleBetween(nose, way) < RUSH.approachAngle ? lengthOf(way) : Infinity
  })
  return Math.min(...gaps)
}

/** Kilometers per second: the farther away everything is, the faster. What lies behind the ship hardly matters. */
function limitAt(world: World, nose: Vec3, { gap, middle }: Obstacle): number {
  const extent = extentOf(systemOf(world.place))
  const isBehind = dot(nose, sub(middle, world.origin)) < 0
  const top = extent / RUSH.crossingSeconds
  // Beyond the last planet there is nothing but the way back.
  const isLeaving = dot(nose, world.origin) > 0
  const edge = isLeaving ? 1 - smoothstep(1.25, 1.7, lengthOf(world.origin) / extent) : 1
  const slowest = Math.max(RUSH.slowest, top * 0.12)
  return Math.min(clamp(gap * (isBehind ? 1.6 : RUSH.caution), slowest, top), Math.max(slowest, goalGap(world, nose) * 0.55)) * edge
}

function flyOn(world: World, ship: ShipState, rush: Rush, input: PilotInput, dt: number, events: WorldEvent[], journey: Journey): void {
  const obstacle = obstacleAt(world)
  const nose = steer(ship, passBy(world.origin, input.sight?.direction ?? noseOf(ship), obstacle), dt)
  const limit = limitAt(world, nose, obstacle) * (input.throttle < 0 ? 0.3 : 1)
  rush.speed = damp(rush.speed, limit, limit > rush.speed ? RUSH.surge : RUSH.brake, dt)
  rush.heading = nose
  world.origin = slideAlong(addScaled(world.origin, nose, rush.speed * dt), obstacle)
  ship.velocity = scale(nose, JUMP.glide)
  ship.lastPosition = ship.position

  const place = placeAhead(world, nose)
  if (place) {
    arrive(world, ship, place, events)
    return
  }
  if (rush.isStopping || journey.isCaught()) stop(world, ship, rush, journey.findSpot(nose), events)
}

/** Nobody flies into a planet. Whoever tries skims over its clouds and leaves it behind on the other side. */
function slideAlong(position: Vec3, { middle, radius }: Obstacle): Vec3 {
  const away = sub(position, middle)
  const least = radius * (1 + RUSH.closest)
  return lengthOf(away) < least ? addScaled(middle, normalize(away), least) : position
}

/** The rest of the way is an ordinary cruise that is already at full speed. */
function arrive(world: World, ship: ShipState, to: PlaceId, events: WorldEvent[]): void {
  const from = world.place
  const seconds = cruiseSeconds(world.origin, to)
  ship.rush = null
  ship.jump = { phase: 'under way', from, to, age: seconds * 0.2, seconds, departure: ship.position, heading: noseOf(ship), origin: world.origin }
  events.push({ type: 'jumpStarted', shipId: ship.id, to }, { type: 'jumpLaunched', shipId: ship.id, to })
}

/** An empty spot somewhere in the open. It has no end, so every stop finds another one. */
function somewhere(world: World): Vec3 {
  const reach = RUSH.spread
  for (let attempt = 0; attempt < 12; attempt++) {
    const spot = vec3(randomBetween(world, -reach, reach), randomBetween(world, -60, 260), randomBetween(world, -reach, reach))
    if (isFree(world.place, spot)) return spot
  }
  return vec3(0, 2400, 0)
}

export const isFree = (place: PlaceId, spot: Vec3): boolean => crowdAt(place, spot) < 0.02 || rocksInReach(place, spot, RUSH.room).length === 0

function stop(world: World, ship: ShipState, rush: Rush, wanted: Vec3 | null, events: WorldEvent[]): void {
  const spot = wanted ?? somewhere(world)
  const heading = noseOf(ship)
  const from = whereIs(world, ship)
  ship.position = ship.lastPosition = addScaled(spot, heading, -JUMP.glide * RUSH.stopSeconds - runAt(1))
  // The planets stay where they are, only the field is another one.
  world.origin = world.lastOrigin = addScaled(from, spot, -0.001)
  world.surroundings = ''
  world.haven = { position: addScaled(spot, heading, -240), heading }
  ship.rush = { ...rush, phase: 'stop', age: 0, anchor: spot, heading }
  events.push({ type: 'rushStopped', shipId: ship.id })
}

function comeToRest(ship: ShipState, { anchor, age, heading }: Rush, events: WorldEvent[]): void {
  const rest = Math.max(0, RUSH.stopSeconds - age)
  ship.position = addScaled(anchor, heading, -JUMP.glide * rest - runAt(rest / RUSH.stopSeconds))
  ship.velocity = scale(heading, JUMP.glide)
  ship.orientation = slerp(ship.orientation, lookRotation(heading), 0.08)
  if (rest > 0) return
  ship.rush = null
  events.push({ type: 'rushEnded', shipId: ship.id })
}

/** Everything one can fly to: how far it is in kilometers, and in which direction. */
export function bodiesAround(world: World, ship: ShipState): { place: PlaceId | null; planet: PlanetId | null; direction: Vec3; distance: number }[] {
  const { places, planets } = SYSTEMS[systemOf(world.place)]
  const from = whereIs(world, ship)
  const see = (place: PlaceId | null, planet: PlanetId | null, position: Vec3) => {
    const way = sub(position, from)
    return { place, planet, direction: normalize(way), distance: lengthOf(way) }
  }
  return [
    ...places.filter((id) => id !== world.place && !isDeserted(id, world.now)).map((place) => see(place, null, PLACES[place].position)),
    ...planets.map((planet) => see(null, planet, PLANETS[planet].position)),
  ]
}

export const isInTheOpen = (world: World): boolean => isOpen(world.place)

/** Ahead of a ship, a little to the side, so that it does not end up inside of whatever it has stopped for. */
export const inViewOf = (middle: Vec3, heading: Vec3, range: number): Vec3 =>
  add(addScaled(middle, heading, -range), scale(normalize(cross(heading, UP)), range * 0.22))
