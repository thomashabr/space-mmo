import { type MissileSpec, TARGETING } from './config.ts'
import {
  add,
  addScaled,
  angleBetween,
  distance,
  dot,
  FORWARD,
  lengthOf,
  normalize,
  rotate,
  sub,
  type Vec3,
} from './math.ts'
import { isGun, isSealed } from './mounts.ts'
import { isPresent } from './ships.ts'
import { areHostile } from './sides.ts'
import type { ShipState, World } from './types.ts'

export const noseOf = (ship: ShipState): Vec3 => rotate(ship.orientation, FORWARD)
/** The way a ship is aiming: along the look of its pilot, or along its nose if there is nobody to look around. */
export const aimOf = (ship: ShipState): Vec3 => ship.sight?.direction ?? noseOf(ship)
/** Where that look comes from. */
export const eyeOf = (ship: ShipState): Vec3 => (ship.sight ? add(ship.position, ship.sight.eye) : ship.position)

export const findShip = (world: World, id: number | null): ShipState | undefined =>
  id === null ? undefined : world.ships.find((ship) => ship.id === id && isPresent(ship))

export function nearestPlayer(world: World, from: Vec3): ShipState | undefined {
  return world.ships
    .filter((ship) => ship.team === 'player' && isPresent(ship))
    .toSorted((a, b) => distance(a.position, from) - distance(b.position, from))[0]
}

/** The closest enemy that can move. Nobody shoots at a flagship with a gun that small. */
export function nearestEnemy(world: World, ship: ShipState): ShipState | undefined {
  let best: ShipState | undefined
  let range = Infinity
  for (const other of world.ships) {
    if (other.mount || !isPresent(other) || !areHostile(ship, other)) continue
    const away = distance(other.position, ship.position)
    if (away >= range) continue
    range = away
    best = other
  }
  return best
}

/** Parts on the far side of a giant are hidden behind its hull. */
function isHidden(world: World, target: ShipState, from: Vec3): boolean {
  if (!target.mount) return false
  const giant = world.giants.find(({ id }) => id === target.mount?.giantId)
  // Nobody wastes a shot on something that is already falling apart.
  if (giant?.phase === 'dying' || isSealed(world, target)) return true
  if (!isGun(target)) return false
  return giant !== undefined && dot(rotate(giant.orientation, target.mount.up), normalize(sub(from, target.position))) < -0.25
}

/** The enemy closest to where the ship is aiming. */
export function pickTarget(world: World, ship: ShipState): number | null {
  const aim = aimOf(ship)
  const eye = eyeOf(ship)
  let best: number | null = null
  let bestScore = Infinity
  for (const other of world.ships) {
    if (!isPresent(other) || !areHostile(ship, other) || isHidden(world, other, ship.position)) continue
    const range = distance(other.position, ship.position)
    if (range > TARGETING.range) continue
    const angle = angleBetween(aim, sub(other.position, eye))
    if (angle > TARGETING.cone) continue
    let score = angle + range / 6000
    if (other.id === ship.targetId) score -= TARGETING.stickiness
    if (score < bestScore) {
      bestScore = score
      best = other.id
    }
  }
  return best
}

/**
 * Seconds until a shot meets something that is `offset` away and moves with `drift`.
 * Shots inherit the velocity of their ship, so only the relative motion matters.
 */
export function secondsToMeet(offset: Vec3, drift: Vec3, shotSpeed: number): number {
  const a = dot(drift, drift) - shotSpeed * shotSpeed
  const b = 2 * dot(offset, drift)
  const c = dot(offset, offset)
  const discriminant = b * b - 4 * a * c
  let seconds = lengthOf(offset) / shotSpeed
  if (Math.abs(a) > 1e-6 && discriminant >= 0) {
    const root = Math.sqrt(discriminant)
    const candidates = [(-b - root) / (2 * a), (-b + root) / (2 * a)].filter((t) => t > 0)
    if (candidates.length > 0) seconds = Math.min(...candidates)
  }
  return seconds
}

/** Where to aim so that a shot meets a moving target. Guns make up for the motion of their own ship. */
export const leadPoint = (shooter: ShipState, target: ShipState, shotSpeed: number): Vec3 =>
  addScaled(
    target.position,
    target.velocity,
    secondsToMeet(sub(target.position, shooter.position), sub(target.velocity, shooter.velocity), shotSpeed),
  )

export function updateLock(ship: ShipState, target: ShipState | undefined, spec: MissileSpec, dt: number): void {
  const inSight =
    target !== undefined &&
    distance(ship.position, target.position) < spec.lockRange &&
    angleBetween(aimOf(ship), sub(target.position, eyeOf(ship))) < spec.lockAngle
  const change = (inSight ? dt : -dt * 2) / spec.lockSeconds
  ship.lock = Math.min(1, Math.max(0, ship.lock + change))
}

/** World position of a point given in the ship's own axes. */
export const localToWorld = (ship: ShipState, local: Vec3): Vec3 =>
  add(ship.position, rotate(ship.orientation, local))
