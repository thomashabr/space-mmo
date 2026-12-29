import { addScaled, segmentSphereEntry } from '../sim/math.ts'
import { entryInto } from '../sim/solids.ts'
import { aimOf, eyeOf } from '../sim/targeting.ts'
import type { Flotsam, FlotsamKind, ShipState, World } from '../sim/types.ts'

/** Meters beyond which nobody can tell a teacup from a saucer. */
const RANGE = 1300
/** Share of its size within which the crosshair points at something, even if a shot would miss it. */
const OUTLINE = 0.8

/** What floats in front of the crosshair, unless a rock hides it. */
export function spotAhead(world: World, me: ShipState): FlotsamKind | null {
  const eye = eyeOf(me)
  const end = addScaled(eye, aimOf(me), RANGE)
  let spotted: Flotsam | null = null
  let way = 1
  for (const flotsam of world.flotsam) {
    const entry = segmentSphereEntry(eye, end, flotsam.position, flotsam.size * OUTLINE)
    if (entry === null || entry >= way) continue
    spotted = flotsam
    way = entry
  }
  if (!spotted) return null
  const there = addScaled(eye, aimOf(me), RANGE * way)
  return world.rocks.some((rock) => entryInto(rock, eye, there) !== null) ? null : spotted.thing
}
