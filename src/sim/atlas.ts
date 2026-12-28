// The galaxy as the rules know it. Every star system has a file of its own in
// src/sim/systems, what everything looks like is decided in src/content.
//
// To add a system: write its file, name it in the three types SystemId, PlanetId
// and PlaceId, and add it to `CHARTS` below. The compiler then lists what is
// still missing.

import { distance, lookRotation, normalize, rotate, scale, sub, UP, unrotate, type Vec3, vec3 } from './math.ts'
import * as campfire from './systems/campfire.ts'
import * as duet from './systems/duet.ts'
import * as jewelbox from './systems/jewelbox.ts'
import * as lighthouse from './systems/lighthouse.ts'
import * as maw from './systems/maw.ts'
import * as metronome from './systems/metronome.ts'
import * as nursery from './systems/nursery.ts'
import type { LandmarkSpec, PlaceSpec, PlanetBody } from './systems/system.ts'
import type { LandmarkKind, PlaceId, PlanetId, SystemId } from './types.ts'

export type { FieldSpec, GuardSpec, LandmarkSpec, PlaceSpec, PlanetBody } from './systems/system.ts'

/** Meters from the middle of a gate to the middle of its hoop. */
export const GATE_RADIUS = 420

interface Chart {
  /** Thousands of light years from the core of the galaxy, which lies in the XZ plane. */
  position: Vec3
  /** Radius of the star in kilometers. */
  starRadius: number
  places: Partial<Record<PlaceId, PlaceSpec>>
  planets?: Partial<Record<PlanetId, PlanetBody>>
}

const CHARTS: Record<SystemId, Chart> = {
  jewelbox: { position: vec3(13, 0, 21), starRadius: 34, ...jewelbox },
  campfire: { position: vec3(1, 0, 30), starRadius: 26, ...campfire },
  nursery: { position: vec3(29, 0, 9), starRadius: 48, ...nursery },
  lighthouse: { position: vec3(-20, 0, 17), starRadius: 90, ...lighthouse },
  duet: { position: vec3(20, 0, -17), starRadius: 44, ...duet },
  metronome: { position: vec3(-17, 0, -20), starRadius: 6, ...metronome },
  maw: { position: vec3(0, 0, 0), starRadius: 120, ...maw },
}

export const PLANETS: Record<PlanetId, PlanetBody> = {
  ...jewelbox.planets,
  ...campfire.planets,
  ...nursery.planets,
  ...lighthouse.planets,
  ...duet.planets,
  ...metronome.planets,
}

export const PLACES: Record<PlaceId, PlaceSpec> = {
  ...jewelbox.places,
  ...campfire.places,
  ...nursery.places,
  ...lighthouse.places,
  ...duet.places,
  ...metronome.places,
  ...maw.places,
}

export interface StarSystem {
  position: Vec3
  starRadius: number
  places: PlaceId[]
  planets: PlanetId[]
}

export const SYSTEMS = Object.fromEntries(
  Object.entries(CHARTS).map(([id, { position, starRadius, places, planets = {} }]) => [
    id,
    { position, starRadius, places: Object.keys(places), planets: Object.keys(planets) },
  ]),
) as Record<SystemId, StarSystem>

export const SYSTEM_IDS = Object.keys(SYSTEMS) as SystemId[]
export const PLACE_IDS = Object.keys(PLACES) as PlaceId[]
export const PLANET_IDS = Object.keys(PLANETS) as PlanetId[]

const HOMES = Object.fromEntries(SYSTEM_IDS.flatMap((id) => SYSTEMS[id].places.map((place) => [place, id]))) as Record<PlaceId, SystemId>
export const systemOf = (place: PlaceId): SystemId => HOMES[place]

/** Thousands of light years between two systems. */
export const lightYears = (from: SystemId, to: SystemId): number => distance(SYSTEMS[from].position, SYSTEMS[to].position)

/** The disc of the galaxy crosses every sky at an angle, so it never gets mistaken for the plane of the planets. */
export const GALAXY_POLE = normalize(vec3(0.46, 0.62, -0.63))
/** Where its core stands in the sky at home. All other directions follow from the chart. */
const TILTED = lookRotation(vec3(-0.62, 0.68, 0.22), GALAXY_POLE)
const FLAT = lookRotation(scale(CHARTS.jewelbox.position, -1), UP)

/** Where in the sky another star stands. The map of the galaxy tells the truth, and the band of the galaxy runs through all of them. */
export const towardsSystem = (from: SystemId, to: SystemId): Vec3 =>
  rotate(TILTED, unrotate(FLAT, normalize(sub(SYSTEMS[to].position, SYSTEMS[from].position))))

/** From a place in a system towards its star, which is where all light comes from. */
export const towardsStar = (position: Vec3): Vec3 => normalize(scale(position, -1))

/** Middle of a planet in the meters of a place. */
export const planetInPlace = (planet: PlanetId, place: PlaceId): Vec3 =>
  scale(sub(PLANETS[planet].position, PLACES[place].position), 1000)

export function findLandmark(place: PlaceId, kind: LandmarkKind): LandmarkSpec {
  const landmark = PLACES[place].landmarks.find((candidate) => candidate.kind === kind)
  if (!landmark) throw new Error(`There is no ${kind} at ${place}.`)
  return landmark
}
