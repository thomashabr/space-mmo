import { addScaled, normalize, type Vec3 } from '../math.ts'
import type { FlotsamKind, GiantKind, GroupKind, LandmarkKind, Ore, PirateKind, PlanetId, Prices, StoneKind } from '../types.ts'

// The building blocks of a star system.
//
// Two scales meet here. Planets and places are given in kilometers from their
// star. Everything inside a place is measured in meters from the place's own
// origin, which keeps the numbers small and lets every place run on its own
// server one day.

export interface PlanetBody {
  position: Vec3
  radius: number
  /** The planet spins around this axis and its ring lies across it. */
  axis: Vec3
  /** Multiples of the radius. */
  ring: { inner: number; outer: number } | null
}

/** Rocks spread along an endless plane. */
export interface FieldSpec {
  /** Points across the plane. */
  axis: Vec3
  /** Distance from the plane at which rocks get rare, in meters. */
  thickness: number
  /** Average number of rocks in one cell on the plane. */
  density: number
  /** Chance that a block of cells on the plane holds a mountain. */
  mountains: number
  /** Chance that a block of cells is full of rich rocks, for fields that are empty everywhere else. */
  pockets?: number
  /** Lumps, unless said otherwise. */
  stones?: StoneKind
  ore: Ore
  /** Share of rocks worth mining. */
  richness: number
}

/** Somewhere in the view of whoever arrives. */
export interface SightSpot {
  /** Degrees to the right of and above the way a ship arrives. */
  yaw: number
  pitch: number
  /** Meters from the point of arrival. */
  distance: number
}

/** A mountain put somewhere on purpose, so that the first look at a place is a good one. */
export interface PeakSpec extends SightSpot {
  radius: number
}

/** Everything that floats around besides rocks, see src/sim/flotsam. */
export interface DriftSpec {
  /** Average number of single things in one cell on the plane of the place. */
  density: number
  /** What they are. The more often something is named, the more of it there is. */
  loners: FlotsamKind[]
  /** Chance that a block of cells on the plane holds a group. */
  chance: number
  groups: GroupKind[]
  /** Groups put somewhere on purpose, for the same reason as peaks. `luck` throws the dice again if a group turns its worst side to whoever arrives. */
  sights: (SightSpot & { group: GroupKind; luck?: number })[]
}

export interface LandmarkSpec {
  kind: LandmarkKind
  position: Vec3
  /** Where its front looks. */
  heading: Vec3
}

/** Pirates, unless the place belongs to the enemy. Then his warships stand there instead. */
export interface GuardSpec {
  crew: PirateKind[]
  post: Vec3
}

export interface PlaceSpec {
  position: Vec3
  planet: PlanetId | null
  /** Ships drop out of a jump here, facing the best view of the place. */
  arrival: { position: Vec3; heading: Vec3 }
  /** Level of the pirates. */
  danger: number
  field: FieldSpec | null
  peaks: PeakSpec[]
  /** Null where a battle or a boss needs all the room. */
  drift: DriftSpec | null
  landmarks: LandmarkSpec[]
  /** What the station pays for a piece of ore, null where there is nobody to sell to. */
  market: Prices | null
  /** No rocks in here. */
  clearings: { position: Vec3; radius: number }[]
  guards: GuardSpec[]
  /** Giants circle a point, and no rock may lie in their way. */
  giant: { kind: GiantKind; around: Vec3 } | null
  /** The same for the wandering freighter, null where it never goes. */
  wandererRoute: Vec3 | null
  /** So close to the star that shields only recover in the shade. */
  scorching: boolean
  /** Where the boss of a raid waits. */
  lair: { position: Vec3; heading: Vec3 } | null
}

/** Nobody and nothing. Places start from here and only say what is different about them. */
export const EMPTY = {
  planet: null,
  field: null,
  peaks: [],
  drift: null,
  landmarks: [],
  market: null,
  clearings: [],
  guards: [],
  giant: null,
  wandererRoute: null,
  scorching: false,
  lair: null,
} satisfies Partial<PlaceSpec>

/** A place next to a planet, described by where the planet stands in the view and how many radii away it is. */
export const nextTo = ({ position, radius }: PlanetBody, towardsPlanet: Vec3, radii: number): Vec3 =>
  addScaled(position, normalize(towardsPlanet), -radii * radius)
