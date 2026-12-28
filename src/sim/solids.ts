import { GATE_RADIUS, type LandmarkSpec, PLACES } from './atlas.ts'
import { beads } from './giant-shape.ts'
import { GIANTS } from './giant-specs.ts'
import { add, addScaled, distance, lengthOf, lookRotation, type Quat, rotate, segmentSphereEntry, sub, type Vec3, vec3 } from './math.ts'
import { raidSolids } from './raid.ts'
import { isMountain, surfaceOf } from './rocks.ts'
import type { GiantState, LandmarkKind, PlaceId, Sphere, World } from './types.ts'

// Large bodies are chains of spheres. One simple test then covers rocks, stations
// and giants alike. Only mountains are too large for that and have their real shape.

export interface Solid extends Sphere {
  /** Ships bump into it, but shots find a way through. */
  porous?: boolean
}

const GATE_THICKNESS = 34
/** Spires that hold a gate in its place: directions around the hoop in radians, and meters from its middle. */
export const ANCHORS = { angles: [1.571, 3.735, 5.69], from: GATE_RADIUS + 32, to: GATE_RADIUS + 452 } as const
/** Arms of a station where big ships lie: directions around its axis, height, and meters from the axis. */
export const PIERS = { angles: [0.35, 1.955, 3.491, 5.096], height: -4, from: 150, to: 330 } as const

const ring = (radius: number, thickness: number, count: number): Sphere[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2
    return { position: vec3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0), radius: thickness }
  })

/** The same lying flat, at a certain height. */
const plate = (radius: number, height: number, thickness: number, count: number): Sphere[] =>
  ring(radius, thickness, count).map(({ position }) => ({ position: vec3(position.x, height, position.y), radius: thickness }))

/** Spheres along the axis of a landmark. */
const column = (from: number, to: number, thickness: number, step = thickness): Sphere[] => beads(vec3(0, from, 0), vec3(0, to, 0), thickness, step)

/** In the axes of the landmark, front towards -Z. */
const LANDMARK_BODIES: Record<LandmarkKind, Sphere[]> = {
  /** A hoop, its middle has to stay free. */
  gate: [
    ...ring(GATE_RADIUS, GATE_THICKNESS, 88),
    ...ANCHORS.angles.flatMap((angle) => {
      const on = (reach: number): Vec3 => vec3(Math.cos(angle) * reach, Math.sin(angle) * reach, 0)
      const { from, to } = ANCHORS
      return beads(on(from), on((from + to) / 2), 38, 36).concat(beads(on((from + to) / 2), on(to), 17, 20))
    }),
  ],
  /** A needle, a plate with a city on it, a tower above, and four piers. */
  station: [
    ...column(-322, -262, 10),
    ...column(-248, -100, 28),
    ...column(-62, -44, 58),
    ...plate(158, -2, 24, 34),
    ...plate(118, 6, 30, 22),
    ...column(36, 56, 78),
    ...column(96, 180, 36),
    ...column(208, 350, 16),
    ...PIERS.angles.flatMap((angle) => {
      const on = (reach: number): Vec3 => vec3(Math.cos(angle) * reach, PIERS.height, Math.sin(angle) * reach)
      return beads(on(PIERS.from + 30), on(PIERS.to), 12, 14)
    }),
  ],
  /** Broken in two halves that drift apart. */
  wreck: [
    ...beads(vec3(-20, 0, -250), vec3(-8, 6, -52), 30, 38),
    ...beads(vec3(26, -34, 62), vec3(74, -52, 236), 38, 34),
  ],
}

function place(bodies: Sphere[], position: Vec3, turn: Quat, porous: boolean): Solid[] {
  return bodies.map((body) => ({ position: add(position, rotate(turn, body.position)), radius: body.radius, porous }))
}

const landmarks = new Map<PlaceId, Solid[]>()

function landmarkSolids(id: PlaceId): Solid[] {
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
    ...landmarkSolids(world.place),
    ...world.giants.filter(({ phase }) => phase !== 'leaving').flatMap(giantSolids),
    ...raidSolids(world),
  ]
}

/** Meters from the middle of a solid to its surface, along an offset from there. */
export const extentOf = (solid: Solid, offset: Vec3): number => (isMountain(solid) ? surfaceOf(solid, offset) : solid.radius)

/** Shortest step on the way into a mountain, in meters. */
const STRIDE = 4

/** Fraction of the segment (0..1) at which it enters a solid, or null for a miss. */
export function entryInto(solid: Solid, from: Vec3, to: Vec3): number | null {
  const entry = segmentSphereEntry(from, to, solid.position, solid.radius)
  if (entry === null || !isMountain(solid)) return entry
  const way = sub(to, from)
  const length = Math.max(distance(from, to), 1e-6)
  // Feels its way through the sphere until it touches stone or comes out on the other side.
  for (let t = entry; t <= 1; ) {
    const offset = sub(addScaled(from, way, t), solid.position)
    const far = lengthOf(offset)
    const gap = far - surfaceOf(solid, offset)
    if (gap <= 0) return t
    if (far > solid.radius && t > entry) return null
    t += Math.max(STRIDE, gap * 0.5) / length
  }
  return null
}

/** Moves a point that belongs to a landmark into the place. */
export const onLandmark = ({ position, heading }: Pick<LandmarkSpec, 'position' | 'heading'>, local: Vec3): Vec3 =>
  add(position, rotate(lookRotation(heading), local))
