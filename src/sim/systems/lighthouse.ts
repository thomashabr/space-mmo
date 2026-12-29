import { addScaled, normalize, vec3 } from '../math.ts'
import { EMPTY, nextTo, type PlaceSpec, type PlanetBody } from './system.ts'

// A blue giant that can be seen from everywhere, with planets keeping their distance.

export const planets = {
  driftwood: { position: vec3(-2600, -40, -4700), radius: 36, axis: normalize(vec3(0.2, 1, 0.3)), ring: null },
  skerry: { position: vec3(4200, -100, 2600), radius: 58, axis: normalize(vec3(-0.3, 1, 0.1)), ring: null },
  foghorn: { position: vec3(-5200, 260, 4300), radius: 76, axis: normalize(vec3(0.42, 0.9, -0.12)), ring: { inner: 1.42, outer: 2.02 } },
} satisfies Record<string, PlanetBody>

export const places = {
  reef: {
    ...EMPTY,
    position: nextTo(planets.skerry, vec3(-0.304, -0.06, 0.951), 2.7),
    planet: 'skerry',
    arrival: { position: vec3(0, 80, 0), heading: vec3(-0.691, -0.02, 0.722) },
    danger: 5,
    drift: {
      density: 0.16, loners: ['jelly', 'manta', 'pod'],
      chance: 0.34, groups: ['shoal', 'flight', 'shoal'],
      sights: [
        { group: 'shoal', yaw: 12, pitch: -6, distance: 560 },
        { group: 'flight', yaw: -22, pitch: 9, distance: 900 },
      ],
    },
    field: { axis: normalize(vec3(-0.2, 1, 0.14)), thickness: 600, density: 0.3, mountains: 0.32, ore: 'crystal', richness: 0.4 },
    peaks: [
      { yaw: 41, pitch: -10, distance: 640, radius: 205 },
      { yaw: 18, pitch: 13, distance: 2000, radius: 290 },
    ],
    landmarks: [{ kind: 'wreck', position: vec3(-1380, -120, 1870), heading: vec3(0.4, 0.2, 0.9) }],
    clearings: [
      { position: vec3(0, 80, 0), radius: 300 },
      { position: vec3(-1380, -120, 1870), radius: 620 },
    ],
    guards: [
      { crew: ['condor', 'vulture', 'vulture'], post: vec3(-3570, 300, 1560) },
      { crew: ['condor', 'condor'], post: vec3(400, 700, 4100) },
    ],
  },
  fogbank: {
    ...EMPTY,
    position: addScaled(nextTo(planets.foghorn, vec3(0.493, 0.03, 0.868), 1.95), planets.foghorn.axis, 7),
    planet: 'foghorn',
    arrival: { position: vec3(0, 420, 0), heading: vec3(0.714, -0.05, 0.7) },
    danger: 6,
    drift: {
      density: 0.16, loners: ['snowflake', 'manta', 'hulk'],
      chance: 0.3, groups: ['flurry', 'flight', 'graveyard'],
      sights: [{ group: 'flurry', yaw: 12, pitch: -8, distance: 520 }],
    },
    field: { axis: planets.foghorn.axis, thickness: 260, density: 0.85, mountains: 0.24, ore: 'ice', richness: 0.38 },
    peaks: [
      { yaw: -39, pitch: 8, distance: 600, radius: 205 },
      { yaw: -24, pitch: -11, distance: 1700, radius: 250 },
    ],
    clearings: [{ position: vec3(0, 420, 0), radius: 360 }],
    guards: [
      { crew: ['condor', 'condor', 'vulture'], post: vec3(1580, 300, 1960) },
      { crew: ['vulture', 'vulture', 'vulture'], post: vec3(4030, 900, 600) },
    ],
    wandererRoute: vec3(1600, 1300, 3940),
  },
  driftfield: {
    ...EMPTY,
    position: nextTo(planets.driftwood, vec3(0.818, -0.06, -0.572), 2.6),
    planet: 'driftwood',
    arrival: { position: vec3(0, 60, 0), heading: vec3(0.988, -0.02, -0.156) },
    danger: 5,
    drift: {
      density: 0.22, loners: ['crate', 'bottle', 'satellite', 'pod'],
      chance: 0.36, groups: ['spill', 'train', 'graveyard', 'spill'],
      sights: [
        { group: 'spill', yaw: -12, pitch: -5, distance: 560 },
        { group: 'train', yaw: 14, pitch: 12, distance: 1300 },
      ],
    },
    field: { axis: normalize(vec3(0.16, 1, 0.1)), thickness: 480, density: 0.42, mountains: 0.34, ore: 'iron', richness: 0.38 },
    peaks: [
      { yaw: 40, pitch: 11, distance: 620, radius: 215 },
      { yaw: 23, pitch: -10, distance: 1800, radius: 300 },
    ],
    clearings: [{ position: vec3(0, 60, 0), radius: 300 }],
    guards: [
      { crew: ['vulture', 'vulture', 'condor'], post: vec3(2730, 120, -30) },
      { crew: ['condor', 'vulture', 'vulture'], post: vec3(2600, 240, -2740) },
    ],
  },
} satisfies Record<string, PlaceSpec>
