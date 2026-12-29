import { MAX_ATTACKERS, PATROL, type ShipSpec } from './config.ts'
import { idleInput, steerTowards, throttleFor } from './flight.ts'
import {
  add,
  addScaled,
  angleBetween,
  cross,
  distance,
  dot,
  isWithin,
  lengthOf,
  normalize,
  scale,
  sub,
  UP,
  type Vec3,
  vec3,
} from './math.ts'
import { randomBetween, randomDirection } from './random.ts'
import { isPresent, specOf, spheresOf } from './ships.ts'
import { areHostile } from './sides.ts'
import type { Solid } from './solids.ts'
import { circle, dodge, flinch, handlingOf, isDodging } from './tactics.ts'
import { findShip, leadPoint, localToWorld, noseOf } from './targeting.ts'
import type { FighterBrain, PilotInput, ShipState, World, WorldEvent } from './types.ts'

// Everybody who fights without a player: pirates, both navies and the patrols of the Flock.

const ATTACK_RANGE = 750
const FIRE_RANGE = 820
const FIRE_ANGLE = 0.09
const TOO_CLOSE = 150
const MAX_ATTACK_SECONDS = 7
/** Whoever keeps circling gives others a turn after a while. */
const MAX_CIRCLE_SECONDS = 11
const BURST_SECONDS = 0.75
const PAUSE_SECONDS = 1.1
/** How much closer somebody else has to be before a fighter lets go of its prey. */
const STUBBORNNESS = 0.55
/** Raiders have come for the traders. */
const LURE = 0.75
/** In a battle everybody wants to be the one who gets the pilot. */
const FAME = 0.68
/** An escort further behind than this hurries up. */
const STRAGGLING = 500
/** Meters within which fighters look out for others in their way. */
const CROWDED = 420
/** Seconds before a head-on collision at which one of them breaks off. */
const NERVE_SECONDS = 1.05

export const createBrain = (post: Vec3, squadId: number, mode: FighterBrain['mode'] = 'patrol', wardId: number | null = null): FighterBrain => ({
  mode,
  timer: 0,
  side: squadId % 2 ? 1 : -1,
  dodge: 0,
  breakDirection: vec3(0, 1, 0),
  burst: 0,
  post,
  squadId,
  preyId: null,
  wardId,
})

/** The closest enemy, with a preference for whoever it is after already. */
function choosePrey(world: World, ship: ShipState, brain: FighterBrain): ShipState | undefined {
  let best: ShipState | undefined
  let bestScore = Infinity
  for (const other of world.ships) {
    if (!isPresent(other) || other.mount || !areHostile(ship, other)) continue
    let score = distance(other.position, ship.position)
    if (other.id === brain.preyId) score *= STUBBORNNESS
    else if (world.errands[other.id]) score *= LURE
    if (world.war && other.team === 'player') score *= FAME
    if (score < bestScore) {
      bestScore = score
      best = other
    }
  }
  return best
}

/** Bends the course around the closest thing in the way. */
export function avoidSolids(solids: readonly Solid[], ship: ShipState, spec: ShipSpec, course: Vec3): Vec3 {
  const direction = normalize(course)
  const speed = lengthOf(ship.velocity)
  const lookAhead = 120 + speed * 1.6
  let nearest = lookAhead
  let bent = direction
  for (const solid of solids) {
    if (solid.yields || !isWithin(solid.position, ship.position, solid.radius * 2 + lookAhead)) continue
    const offset = sub(solid.position, ship.position)
    const along = dot(offset, direction)
    const gap = along - solid.radius
    if (along < 0 || gap > nearest) continue
    const sideways = addScaled(offset, direction, -along)
    const clearance = solid.radius + spec.radius * 2.5
    const miss = lengthOf(sideways)
    if (miss > clearance) continue
    nearest = gap
    // Dead center has no sideways direction, so any perpendicular will do.
    const away = miss > 1 ? scale(sideways, -1 / miss) : normalize(cross(direction, UP))
    bent = normalize(add(direction, scale(away, 1.4 * Math.min(1, 1 - gap / lookAhead) + 0.25)))
  }
  return bent
}

/** Everybody close by whom a ship should not run into. */
const crowdAround = (world: World, ship: ShipState, prey: ShipState | undefined): Solid[] =>
  world.ships
    .filter((other) => other !== ship && other !== prey && isPresent(other) && !other.mount && isWithin(other.position, ship.position, CROWDED))
    .flatMap((other) => spheresOf(other).map((position) => ({ position, radius: specOf(other).radius })))

/** A pilot gets out of the way on their own, but two computers meet head-on. */
const isPiloted = (ship: ShipState, enemy: ShipState): boolean => ship.team === 'player' || enemy.team === 'player'

/** Whether it is time to break off an attack before both ships collide. */
function isTooClose(ship: ShipState, enemy: ShipState, range: number): boolean {
  const { radius, stretch } = specOf(enemy)
  const gap = range - radius - stretch
  if (gap < TOO_CLOSE) return true
  if (isPiloted(ship, enemy)) return false
  const closing = dot(sub(ship.velocity, enemy.velocity), normalize(sub(enemy.position, ship.position)))
  return gap < closing * NERVE_SECONDS
}

/** The whole squad wakes up at once, and only the first one reports it. */
function alertSquad(world: World, ship: ShipState, brain: FighterBrain, prey: ShipState, events: WorldEvent[]): void {
  const mates = world.ships.filter((other) => other.alive && world.brains[other.id]?.squadId === brain.squadId)
  for (const mate of mates) switchMode(world.brains[mate.id], 'approach')
  if (ship.team === 'flock') events.push({ type: 'patrolAlerted', shipId: ship.id, preyId: prey.id })
  else events.push({ type: 'enemiesAlerted', squadId: brain.squadId, kinds: mates.map((mate) => mate.kind), faction: ship.faction, preyId: prey.id })
}

/** Lazy circles around the post. */
function patrol(ship: ShipState, post: Vec3): Vec3 {
  const outward = sub(ship.position, post)
  const reach = Math.max(lengthOf(outward), 1)
  const along = normalize(cross(UP, outward))
  return add(along, scale(outward, (PATROL.radius - reach) / (reach * PATROL.radius) * 1.4))
}

/** Flies beside somebody and keeps their pace. */
function accompany(ship: ShipState, spec: ShipSpec, ward: ShipState): { course: Vec3; throttle: number; boost: boolean } {
  const { radius, stretch } = specOf(ward)
  const side = ship.id % 2 ? 1 : -1
  const place = localToWorld(ward, vec3(side * (radius + spec.radius + 34), 10, stretch + 26))
  const gap = sub(place, ship.position)
  const nose = noseOf(ward)
  const pace = lengthOf(ward.velocity)
  return {
    // Aims ahead of the place. The closer the ship gets, the calmer its nose becomes.
    course: addScaled(gap, nose, 110 + pace),
    throttle: throttleFor(spec, pace + dot(gap, nose) * 0.6),
    boost: lengthOf(gap) > STRAGGLING,
  }
}

/** In a battle everybody knows where the enemy is. */
const sightOf = (world: World, ship: ShipState, brain: FighterBrain): number =>
  world.war ? Infinity : ship.team === 'flock' && brain.wardId === null ? PATROL.watch : PATROL.sight

/** Nobody to fight, or somebody who has got away. */
const hasLost = (world: World, ship: ShipState, brain: FighterBrain, enemy: ShipState | undefined): boolean =>
  !enemy || (distance(enemy.position, brain.post) > PATROL.leash && distance(enemy.position, ship.position) > sightOf(world, ship, brain))

/**
 * Fighters circle their post or stay with their ward until they see somebody. Then
 * they fly attack runs: close in, shoot while the nose is on target, break away and
 * come around again. They steer through the same flight rules as the player, so
 * they cannot do anything a player could not.
 */
export function thinkFighter(
  world: World,
  ship: ShipState,
  brain: FighterBrain,
  solids: readonly Solid[],
  dt: number,
  events: WorldEvent[],
): PilotInput {
  const input = idleInput()
  const spec = specOf(ship)
  const { tactic, hold, isNimble, swivel } = handlingOf(ship.kind)
  const clearCourse = (course: Vec3): Vec3 =>
    avoidSolids(crowdAround(world, ship, brain.mode === 'attack' ? enemy : undefined), ship, spec, avoidSolids(solids, ship, spec, course))
  const ward = findShip(world, brain.wardId)
  const enemy = choosePrey(world, ship, brain)
  const range = enemy ? distance(ship.position, enemy.position) : Infinity
  brain.timer += dt
  if (isNimble) flinch(brain, ship.secondsSinceDamage < dt * 1.5, dt)
  // Whoever protects a ship on its way has no other place to go back to.
  if (ward) brain.post = ward.position

  if (brain.mode === 'run') return { ...input, throttle: 0.5, ...steerTowards(ship, clearCourse(sub(brain.post, ship.position))) }

  if (brain.mode === 'patrol') {
    const provoked = ship.team !== 'flock' && ship.secondsSinceDamage < 1
    if (enemy && (range < sightOf(world, ship, brain) || provoked)) alertSquad(world, ship, brain, enemy, events)
  } else if (hasLost(world, ship, brain, enemy)) {
    switchMode(brain, 'patrol')
  }
  if (brain.mode === 'patrol' || !enemy) {
    brain.preyId = null
    const { course, ...pace } = ward ? accompany(ship, spec, ward) : { course: patrol(ship, brain.post), throttle: -0.2 }
    return { ...input, ...pace, ...steerTowards(ship, clearCourse(course), ward ? undefined : 1) }
  }
  brain.preyId = enemy.id

  let course: Vec3

  if (brain.mode === 'break') {
    course = brain.breakDirection
    input.throttle = 1
    if (isPiloted(ship, enemy)) input.boost = brain.timer < 1.1
    // Sliding to the side works at once, while a turn needs a moment to change the course.
    else input.strafe = brain.timer < 1.3 ? 1 : 0
    if (brain.timer > 2.4) switchMode(brain, 'approach')
  } else if (brain.mode === 'attack') {
    course = sub(leadPoint(ship, enemy, spec.gun.speed), ship.position)
    if (tactic === 'dart') input.throttle = range < 220 ? 0.3 : 1
    else Object.assign(input, circle(spec, brain, range, hold))
    const onTarget = angleBetween(noseOf(ship), course) < Math.max(FIRE_ANGLE, swivel) && range < FIRE_RANGE
    input.aimAssist = swivel
    brain.burst += dt
    if (brain.burst > BURST_SECONDS + PAUSE_SECONDS) brain.burst = 0
    input.fire = onTarget && brain.burst < BURST_SECONDS
    if (tactic === 'broadside') {
      if (range > ATTACK_RANGE * 1.4) switchMode(brain, 'approach')
    } else if (tactic === 'circle' ? brain.timer > MAX_CIRCLE_SECONDS : isTooClose(ship, enemy, range) || brain.timer > MAX_ATTACK_SECONDS) {
      brain.breakDirection = breakAwayFrom(world, ship, enemy)
      switchMode(brain, 'break')
    }
  } else {
    const attackers = Object.values(world.brains).filter((other) => other.mode === 'attack' && other.preyId === enemy.id).length
    const mayAttack = attackers < MAX_ATTACKERS
    // Those waiting for their turn circle at the edge of the fight.
    const flank = scale(cross(normalize(sub(enemy.position, ship.position)), UP), ship.id % 2 ? 420 : -420)
    course = sub(add(enemy.position, mayAttack ? scale(flank, 0.25) : flank), ship.position)
    input.throttle = 1
    input.boost = range > 1300
    if (mayAttack && range < ATTACK_RANGE) {
      brain.burst = randomBetween(world, 0, PAUSE_SECONDS)
      switchMode(brain, 'attack')
    }
  }

  return { ...input, ...steerTowards(ship, clearCourse(course)), ...(isDodging(brain) && dodge(brain)) }
}

/** Shooting at a fighter is the surest way to draw its attention. */
export function provokeFighters(world: World, events: readonly WorldEvent[]): void {
  for (const event of events) {
    if (event.type === 'shipHit' && event.attackerId !== null && world.brains[event.shipId]) world.brains[event.shipId].preyId = event.attackerId
  }
}

function switchMode(brain: FighterBrain, mode: FighterBrain['mode']): void {
  brain.mode = mode
  brain.timer = 0
}

/** Past the enemy and off to a side, never straight back into their guns. */
function breakAwayFrom(world: World, ship: ShipState, enemy: ShipState): Vec3 {
  const past = normalize(sub(enemy.position, ship.position))
  const random = randomDirection(world)
  // Like on a road: if both of them keep to the right, they get past each other.
  const wish = isPiloted(ship, enemy) ? random : add(cross(past, UP), scale(random, 0.4))
  const side = normalize(addScaled(wish, past, -dot(wish, past)))
  return normalize(add(past, scale(vec3(side.x, side.y * 0.5, side.z), 1.3)))
}
