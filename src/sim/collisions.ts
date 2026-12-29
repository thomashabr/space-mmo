import { damageShip } from './combat.ts'
import { RAMMING } from './config.ts'
import { isGone, strike } from './flotsam/breaking.ts'
import { isFlotsam } from './flotsam/index.ts'
import { add, addScaled, dot, isWithin, lengthOf, normalize, scale, sub, type Vec3 } from './math.ts'
import { isPresent, reachOf, specOf, spheresOf } from './ships.ts'
import { clearanceOf, type Solid } from './solids.ts'
import type { Flotsam, ShipState, World, WorldEvent } from './types.ts'

const BOUNCE = 0.45
const DAMAGE_PER_SPEED = 0.11
const MAX_COLLISION_DAMAGE = 28
/** Slow scrapes only push the ship away. */
const HARMLESS_SPEED = 40

/** A light ship makes way for a heavy one. */
function weightOf(ship: ShipState): number {
  const { radius, stretch } = specOf(ship)
  return radius * radius * (radius + stretch)
}

/** Moves the ship out of the obstacle and reflects the part of its velocity that points inside. */
function bounce(ship: ShipState, outward: Vec3, depth: number, events: WorldEvent[]): void {
  ship.position = addScaled(ship.position, outward, depth)
  const inwardSpeed = -dot(ship.velocity, outward)
  if (inwardSpeed <= 0) return
  ship.velocity = addScaled(ship.velocity, outward, inwardSpeed * (1 + BOUNCE))
  if (inwardSpeed < HARMLESS_SPEED) return

  const point = addScaled(ship.position, outward, -specOf(ship).radius)
  events.push({ type: 'collision', shipId: ship.id, position: point, speed: inwardSpeed })
  damageShip(ship, Math.min(MAX_COLLISION_DAMAGE, inwardSpeed * DAMAGE_PER_SPEED), point, null, events)
}

/** Whether something gives way. It is weaker than most ships, but not than all of them. */
function ram(world: World, ship: ShipState, flotsam: Flotsam, outward: Vec3, events: WorldEvent[]): boolean {
  const speed = -dot(ship.velocity, outward)
  if (speed < HARMLESS_SPEED) return false
  strike(world, flotsam, speed * specOf(ship).radius * RAMMING.force, ship.id, events)
  if (!isGone(world, flotsam)) return false
  ship.velocity = scale(ship.velocity, 1 - RAMMING.drag)
  return true
}

export function resolveCollisions(world: World, solids: readonly Solid[], events: WorldEvent[]): void {
  // Parts of a giant sit on its hull, which already stops everybody.
  const flying = world.ships.filter((ship) => isPresent(ship) && !ship.mount)
  const reaches = flying.map(reachOf)

  for (const [i, ship] of flying.entries()) {
    const { radius } = specOf(ship)
    let spheres: Vec3[] | null = null
    for (const solid of solids) {
      if (solid.yields || !isWithin(ship.position, solid.position, solid.radius + reaches[i])) continue
      if (isFlotsam(solid) && isGone(world, solid)) continue
      // Seen from the ship, so that a push out of one solid counts for the next one.
      spheres ??= spheresOf(ship).map((middle) => sub(middle, ship.position))
      for (const sphere of spheres) {
        const offset = sub(add(ship.position, sphere), solid.position)
        if (lengthOf(offset) - radius >= solid.radius) continue
        const { gap, outward } = clearanceOf(solid, offset)
        if (gap >= radius) continue
        if (isFlotsam(solid) && ram(world, ship, solid, outward, events)) break
        bounce(ship, outward, radius - gap, events)
      }
    }
  }

  for (let i = 0; i < flying.length; i++) {
    for (let j = i + 1; j < flying.length; j++) {
      if (isWithin(flying[i].position, flying[j].position, reaches[i] + reaches[j])) collide(flying[i], flying[j], events)
    }
  }
}

function collide(a: ShipState, b: ShipState, events: WorldEvent[]): void {
  const reach = specOf(a).radius + specOf(b).radius
  let deepest = 0
  let outward: Vec3 | null = null
  for (const mine of spheresOf(a)) {
    for (const theirs of spheresOf(b)) {
      const offset = sub(mine, theirs)
      const depth = reach - lengthOf(offset)
      if (depth <= deepest) continue
      deepest = depth
      outward = normalize(offset)
    }
  }
  if (!outward) return
  const share = weightOf(b) / (weightOf(a) + weightOf(b))
  bounce(a, outward, deepest * share, events)
  bounce(b, scale(outward, -1), deepest * (1 - share), events)
}
