import type { LandmarkSpec } from './atlas.ts'
import { LANE } from './config.ts'
import { addScaled, lookRotation, rotate, vec3 } from './math.ts'
import { onLandmark } from './solids.ts'
import type { Lane } from './types.ts'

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

/** The straight way past a dock. */
export function laneAlong(station: LandmarkSpec, dock: number): Lane {
  const { angle, height, way } = DOCKS[dock]
  const berth = onLandmark(station, vec3(Math.cos(angle) * BERTH, height, Math.sin(angle) * BERTH))
  const course = rotate(lookRotation(station.heading), vec3(-Math.sin(angle) * way, 0, Math.cos(angle) * way))
  return { start: addScaled(berth, course, -LANE.approach), course, stopAfter: LANE.approach, leaveAfter: LANE.approach + LANE.departure }
}
