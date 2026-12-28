import { type LandmarkSpec, PLACES } from './atlas.ts'
import { LANE } from './config.ts'
import { cellsAround, MOUNTAIN_REACH, rocksInCell } from './fields.ts'
import { addScaled, cross, lookRotation, normalize, rotate, scale, segmentSphereEntry, UP, type Vec3, vec3 } from './math.ts'
import { randomBetween, randomDirection } from './random.ts'
import { onLandmark } from './solids.ts'
import type { Lane, World } from './types.ts'

// The ways traders fly through a place. They are straight and free of obstacles,
// so a freighter never has to do what it is bad at.

/**
 * The arms of a station where ships can stop, seen from its middle. Each of them has
 * a height of its own, so the lanes that lead past them never cross. `way` is the
 * side a ship comes from.
 */
export const DOCKS = [
  { angle: 0.5, height: -84, way: 1 },
  { angle: 2.594, height: -142, way: -1 },
  { angle: 4.689, height: -200, way: 1 },
] as const

/** Meters from the axis of the station to the middle of a ship at its dock. */
const BERTH = 104

export function laneAlong(station: LandmarkSpec, dock: number): Lane {
  const { angle, height, way } = DOCKS[dock]
  const berth = onLandmark(station, vec3(Math.cos(angle) * BERTH, height, Math.sin(angle) * BERTH))
  const course = rotate(lookRotation(station.heading), vec3(-Math.sin(angle) * way, 0, Math.cos(angle) * way))
  return { start: addScaled(berth, course, -LANE.approach), course, stopAfter: LANE.approach, leaveAfter: LANE.approach + LANE.departure }
}

/** Share of the lane before its closest point to the pilot. Traders have to come before they can be seen leaving. */
const LEAD = 0.42
const ATTEMPTS = 30

/** A way through the wild that passes by a point and hits no rock, null when there is none. */
export function laneBy(world: World, point: Vec3): Lane | null {
  const { field } = PLACES[world.place]
  const up = field?.axis ?? UP
  const rocks = [...cellsAround(world.place, point, LANE.passage * (1 - LEAD) + LANE.aside[1] + MOUNTAIN_REACH)].flatMap((cell) => rocksInCell(world.place, ...cell))
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const course = normalize(cross(up, randomDirection(world)))
    const tilt = randomBetween(world, 0, Math.PI * 2)
    const sideways = addScaled(scale(cross(up, course), Math.cos(tilt)), up, Math.sin(tilt))
    const closest = addScaled(point, sideways, randomBetween(world, ...LANE.aside))
    const start = addScaled(closest, course, -LANE.passage * LEAD)
    const end = addScaled(start, course, LANE.passage)
    if (rocks.some(({ position, radius }) => segmentSphereEntry(start, end, position, radius + LANE.clearance) !== null)) continue
    return { start, course, stopAfter: LANE.passage, leaveAfter: LANE.passage }
  }
  return null
}
