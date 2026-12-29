import { PLACES } from './atlas.ts'
import { cellsAround } from './cells.ts'
import { LANE } from './config.ts'
import { MOUNTAIN_REACH, rocksInCell } from './fields.ts'
import { flotsamInCell } from './flotsam/index.ts'
import { addScaled, cross, normalize, scale, segmentSphereEntry, UP, type Vec3 } from './math.ts'
import { randomBetween, randomDirection } from './random.ts'
import { landmarkSolids, type Solid } from './solids.ts'
import type { Lane, World } from './types.ts'

// The ways traders fly through a place, see src/sim/docks.ts for those that lead past a
// station. They are straight and free of obstacles, so a freighter never has to do what it is bad at.

/** Share of the lane before its closest point to the pilot. Traders have to come before they can be seen leaving. */
const LEAD = 0.42
const ATTEMPTS = 30

/** A way through the wild that passes by a point and hits nothing, null when there is none. */
export function laneBy(world: World, point: Vec3): Lane | null {
  const { field } = PLACES[world.place]
  const up = field?.axis ?? UP
  const cells = [...cellsAround(world.place, point, LANE.passage * (1 - LEAD) + LANE.aside[1] + MOUNTAIN_REACH)]
  const rocks: Solid[] = cells.flatMap((cell) => rocksInCell(world.place, ...cell))
  const flotsam: Solid[] = cells.flatMap((cell) => flotsamInCell(world.place, cell))
  const obstacles = [...rocks, ...flotsam, ...landmarkSolids(world.place)].filter(({ yields }) => !yields)
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const course = normalize(cross(up, randomDirection(world)))
    const tilt = randomBetween(world, 0, Math.PI * 2)
    const sideways = addScaled(scale(cross(up, course), Math.cos(tilt)), up, Math.sin(tilt))
    const closest = addScaled(point, sideways, randomBetween(world, ...LANE.aside))
    const start = addScaled(closest, course, -LANE.passage * LEAD)
    const end = addScaled(start, course, LANE.passage)
    if (obstacles.some(({ position, radius }) => segmentSphereEntry(start, end, position, radius + LANE.clearance) !== null)) continue
    return { start, course, stopAfter: LANE.passage, leaveAfter: LANE.passage }
  }
  return null
}
