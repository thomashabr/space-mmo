import { damageShip } from './combat.ts'
import { add, addScaled, dot, isWithin, lengthOf, normalize, scale, sub, type Vec3 } from './math.ts'
import { isPresent, reachOf, specOf, spheresOf } from './ships.ts'
import { extentOf, type Solid } from './solids.ts'
import type { ShipState, World, WorldEvent } from './types.ts'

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

export function resolveCollisions(world: World, solids: readonly Solid[], events: WorldEvent[]): void {
  // Parts of a giant sit on its hull, which already stops everybody.
  const flying = world.ships.filter((ship) => isPresent(ship) && !ship.mount)
  const reaches = flying.map(reachOf)

  for (const [i, ship] of flying.entries()) {
    const { radius } = specOf(ship)
    let spheres: Vec3[] | null = null
    for (const solid of solids) {
      if (!isWithin(ship.position, solid.position, solid.radius + reaches[i])) continue
      // Seen from the ship, so that a push out of one solid counts for the next one.
      spheres ??= spheresOf(ship).map((middle) => sub(middle, ship.position))
      for (const sphere of spheres) {
        const offset = sub(add(ship.position, sphere), solid.position)
        const far = lengthOf(offset) - radius
        if (far >= solid.radius) continue
        const gap = far - extentOf(solid, offset)
        if (gap < 0) bounce(ship, normalize(offset), -gap, events)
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
