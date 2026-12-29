import { PLACES } from './atlas.ts'
import { LANE } from './config.ts'
import { DOCKS, laneAlong } from './docks.ts'
import { GIANTS } from './giant-specs.ts'
import { addScaled, distance, segmentSphereEntry, type Vec3 } from './math.ts'
import { landmarkSolids } from './solids.ts'
import type { PlaceId, Sphere } from './types.ts'

// Where nothing may float: around whoever arrives, waits or passes by.

/** Room around the posts of pirates, who would otherwise wait inside of a rock. */
const POST_ROOM = 340
/** Rocks have to stay away from arriving ships, see `clearings` of a place. Whatever else floats around may come this close. */
const ARRIVAL_ROOM = 130
/** Ships have to find their way through a gate. */
const GATE_ROOM = 560
/** Between a landmark and anything that floats by. */
const GAP = 24

const touches = (sphere: Sphere, other: Sphere, gap = 0): boolean => distance(sphere.position, other.position) < sphere.radius + other.radius + gap

/** Giants and guards on their rounds. */
const rounds = Object.fromEntries(
  Object.entries(PLACES).map(([id, { guards, giant, wandererRoute }]) => {
    const spheres: Sphere[] = guards.map(({ post }) => ({ position: post, radius: POST_ROOM }))
    if (giant) spheres.push({ position: giant.around, radius: GIANTS[giant.kind].orbit + GIANTS[giant.kind].reach })
    if (wandererRoute) spheres.push({ position: wandererRoute, radius: GIANTS.marabou.orbit + GIANTS.marabou.reach })
    return [id, spheres]
  }),
) as Record<PlaceId, Sphere[]>

/** Whether a rock would be in the way. */
export const isClosedToRocks = (place: PlaceId, rock: Sphere): boolean => [...PLACES[place].clearings, ...rounds[place]].some((room) => touches(rock, room))

const lanes = new Map<PlaceId, { from: Vec3; to: Vec3 }[]>()

/** The ways of the traders past the docks of a station. */
function lanesOf(place: PlaceId): { from: Vec3; to: Vec3 }[] {
  let ways = lanes.get(place)
  if (!ways) {
    ways = PLACES[place].landmarks
      .filter(({ kind }) => kind === 'station')
      .flatMap((station) => DOCKS.map((_, dock) => laneAlong(station, dock)))
      .map(({ start, course, leaveAfter }) => ({ from: start, to: addScaled(start, course, leaveAfter) }))
    lanes.set(place, ways)
  }
  return ways
}

/** Whether anything else would be in the way. */
export function isClosed(place: PlaceId, thing: Sphere): boolean {
  const { arrival, landmarks } = PLACES[place]
  return (
    touches(thing, { position: arrival.position, radius: ARRIVAL_ROOM }) ||
    rounds[place].some((room) => touches(thing, room)) ||
    landmarks.some(({ kind, position }) => kind === 'gate' && touches(thing, { position, radius: GATE_ROOM })) ||
    landmarkSolids(place).some((solid) => touches(thing, solid, GAP)) ||
    lanesOf(place).some(({ from, to }) => segmentSphereEntry(from, to, thing.position, thing.radius + LANE.clearance) !== null)
  )
}
