import { type LandmarkSpec, PLACES } from './atlas.ts'
import { GIANTS } from './giant-specs.ts'
import { LANDMARK_BODIES } from './landmarks/index.ts'
import { add, addScaled, clamp, distance, lengthOf, lookRotation, normalize, type Quat, rotate, segmentSphereEntry, sub, type Vec3, vec3 } from './math.ts'
import { raidSolids } from './raid.ts'
import { isRock, isShaped, surfaceOf } from './rocks.ts'
import type { GiantState, PlaceId, Rock, Sphere, World } from './types.ts'

// Large bodies are chains of spheres. One simple test then covers rocks, stations
// and giants alike. Only rocks too large or too thin for that have their real shape.

export interface Solid extends Sphere {
  /** Ships bump into it, but shots find a way through. */
  porous?: boolean
  /** The other way round: shots hit it, but it yields to ships. */
  yields?: boolean
}

function place(bodies: Sphere[], position: Vec3, turn: Quat, porous: boolean): Solid[] {
  return bodies.map((body) => ({ position: add(position, rotate(turn, body.position)), radius: body.radius, porous }))
}

const landmarks = new Map<PlaceId, Solid[]>()

export function landmarkSolids(id: PlaceId): Solid[] {
  let solids = landmarks.get(id)
  if (!solids) {
    solids = PLACES[id].landmarks.flatMap(({ kind, position, heading }) => place(LANDMARK_BODIES[kind], position, lookRotation(heading), false))
    landmarks.set(id, solids)
  }
  return solids
}

/** Flagships hold their position for minutes, and there are hundreds of spheres in each of them. */
const giants = new WeakMap<GiantState, { position: Vec3; orientation: Quat; solids: Solid[] }>()

function giantSolids(giant: GiantState): Solid[] {
  const { kind, position, orientation } = giant
  const known = giants.get(giant)
  if (known && known.position === position && known.orientation === orientation) return known.solids
  const { hull, cage } = GIANTS[kind]
  const solids = [...place(hull, position, orientation, false), ...place(cage, position, orientation, true)]
  giants.set(giant, { position, orientation, solids })
  return solids
}

/** Everything hard around, gathered once per step. Whoever flees with a jump is in nobody's way. */
export function solidsOf(world: World): Solid[] {
  return [
    ...world.rocks,
    ...world.flotsam,
    ...landmarkSolids(world.place),
    ...world.giants.filter(({ phase }) => phase !== 'leaving').flatMap(giantSolids),
    ...raidSolids(world),
  ]
}

/** Meters from the middle of a solid to its surface, along an offset from there. */
export const extentOf = (solid: Solid, offset: Vec3): number => (isRock(solid) ? surfaceOf(solid, offset) : solid.radius)

export interface Clearance {
  /** Meters to the closest point of the surface, negative inside. */
  gap: number
  /** The shortest way out. */
  outward: Vec3
}

/** Share of the radius of a rock within which its surface hardly bends. */
const FACET = 0.04

/** How far a point is from a solid. The point is given as an offset from the middle of it. */
export const clearanceOf = (solid: Solid, offset: Vec3): Clearance =>
  isShaped(solid) ? clearanceOfRock(solid, offset) : { gap: lengthOf(offset) - solid.radius, outward: normalize(offset) }

/**
 * Along a line to its middle a flat rock seems much farther away than it is, and that is
 * not the way out of it either. The slope of this distance corrects both.
 */
function clearanceOfRock(rock: Rock, offset: Vec3): Clearance {
  const height = (at: Vec3): number => lengthOf(at) - surfaceOf(rock, at)
  const step = rock.radius * FACET
  const here = height(offset)
  const slope = vec3(
    (height({ ...offset, x: offset.x + step }) - here) / step,
    (height({ ...offset, y: offset.y + step }) - here) / step,
    (height({ ...offset, z: offset.z + step }) - here) / step,
  )
  const steepness = Math.max(1, lengthOf(slope))
  return { gap: here / steepness, outward: normalize(slope) }
}

/** Shortest and longest step on the way into a shaped rock, in meters. A thin one could be missed with a long one. */
const STRIDE = { least: 1, most: 4 } as const

/** Fraction of the segment (0..1) at which it enters a solid, or null for a miss. */
export function entryInto(solid: Solid, from: Vec3, to: Vec3): number | null {
  const entry = segmentSphereEntry(from, to, solid.position, solid.radius)
  if (entry === null || !isShaped(solid)) return entry
  const way = sub(to, from)
  const length = Math.max(distance(from, to), 1e-6)
  const stride = clamp(solid.radius * FACET, STRIDE.least, STRIDE.most)
  // Feels its way through the sphere until it touches stone or comes out on the other side.
  for (let t = entry; t <= 1; ) {
    const offset = sub(addScaled(from, way, t), solid.position)
    if (lengthOf(offset) > solid.radius && t > entry) return null
    const { gap } = clearanceOf(solid, offset)
    if (gap <= 0) return t
    t += Math.max(stride, gap * 0.5) / length
  }
  return null
}

/** Moves a point that belongs to a landmark into the place. */
export const onLandmark = ({ position, heading }: Pick<LandmarkSpec, 'position' | 'heading'>, local: Vec3): Vec3 =>
  add(position, rotate(lookRotation(heading), local))
