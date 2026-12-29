import { addScaled, normalize, vec3 } from '../math.ts'
import { EMPTY, nextTo, type PlaceSpec, type PlanetBody } from './system.ts'

// A star so young that its planets are still being put together out of dust.

const DISC = normalize(vec3(0.06, 1, -0.04))

export const planets = {
  marble: { position: vec3(1500, 0, -700), radius: 40, axis: normalize(vec3(0.1, 1, 0.1)), ring: null },
  rattle: { position: vec3(-2600, 80, -1900), radius: 62, axis: normalize(vec3(-0.3, 1, 0.24)), ring: { inner: 1.3, outer: 2.6 } },
} satisfies Record<string, PlanetBody>

export const places = {
  sandbox: {
    ...EMPTY,
    position: nextTo(planets.marble, vec3(0.358, -0.06, 0.932), 2.7),
    planet: 'marble',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.122, -0.02, 0.992) },
    danger: 2,
    drift: {
      density: 0.14, loners: ['comet', 'satellite', 'pod'],
      chance: 0.26, groups: ['comets', 'spill', 'train'],
      sights: [{ group: 'comets', yaw: -12, pitch: 11, distance: 900 }],
    },
    field: { axis: DISC, thickness: 420, density: 0.72, mountains: 0.5, ore: 'iron', richness: 0.34 },
    peaks: [
      { yaw: 38, pitch: -13, distance: 600, radius: 190 },
      { yaw: 21, pitch: 12, distance: 1800, radius: 310 },
      { yaw: 8, pitch: -14, distance: 2700, radius: 360 },
    ],
    clearings: [{ position: vec3(0, 60, 0), radius: 380 }],
    guards: [{ crew: ['vulture', 'vulture', 'vulture'], post: vec3(-20, 110, 2620) }],
    wandererRoute: vec3(1900, 1100, 3600),
  },
  rattlerings: {
    ...EMPTY,
    position: addScaled(nextTo(planets.rattle, vec3(-0.67, 0.04, 0.74), 2.2), planets.rattle.axis, 6),
    planet: 'rattle',
    arrival: { position: vec3(0, 400, 0), heading: vec3(-0.409, -0.05, 0.912) },
    danger: 3,
    drift: {
      density: 0.16, loners: ['snowflake', 'snowflake', 'comet'],
      chance: 0.32, groups: ['flurry', 'flurry', 'comets'],
      sights: [{ group: 'flurry', yaw: 10, pitch: -8, distance: 480 }],
    },
    field: { axis: planets.rattle.axis, thickness: 260, density: 0.8, mountains: 0.15, ore: 'ice', richness: 0.38 },
    peaks: [
      { yaw: -39, pitch: 7, distance: 640, radius: 195 },
      { yaw: -21, pitch: -9, distance: 2100, radius: 250 },
    ],
    clearings: [{ position: vec3(0, 400, 0), radius: 360 }],
    guards: [{ crew: ['condor', 'vulture', 'vulture'], post: vec3(-1350, 300, 2030) }],
  },
} satisfies Record<string, PlaceSpec>
