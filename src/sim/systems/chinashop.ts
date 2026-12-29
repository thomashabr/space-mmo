import { addScaled, normalize, vec3 } from '../math.ts'
import { EMPTY, nextTo, type PlaceSpec, type PlanetBody } from './system.ts'

// A white star among broken things. One of its planets has been cracked open like an egg.

export const planets = {
  humpty: { position: vec3(-1900, 60, -1700), radius: 96, axis: normalize(vec3(0.16, 1, -0.1)), ring: null },
  saucer: { position: vec3(3900, -160, 2100), radius: 82, axis: normalize(vec3(-0.3, 0.92, 0.24)), ring: { inner: 1.2, outer: 2.9 } },
  sugar: { position: vec3(900, 140, -4300), radius: 34, axis: normalize(vec3(0.3, 1, 0.1)), ring: null },
} satisfies Record<string, PlanetBody>

export const places = {
  topshelf: {
    ...EMPTY,
    position: addScaled(nextTo(planets.saucer, vec3(0.45, 0.05, 0.893), 2.3), planets.saucer.axis, 7),
    planet: 'saucer',
    arrival: { position: vec3(0, 420, 0), heading: vec3(-0.22, -0.05, 0.975) },
    danger: 8,
    drift: {
      density: 0.2, loners: ['teacup', 'plate', 'spoon', 'plate'],
      chance: 0.4, groups: ['teaset'],
      sights: [{ group: 'teaset', yaw: -12, pitch: -5, distance: 440 }],
    },
    field: { axis: planets.saucer.axis, thickness: 300, density: 0.75, mountains: 0.2, stones: 'shards', ore: 'cobalt', richness: 0.28 },
    peaks: [
      { yaw: 40, pitch: 5, distance: 640, radius: 200 },
      { yaw: 22, pitch: -9, distance: 1900, radius: 300 },
    ],
    clearings: [{ position: vec3(0, 420, 0), radius: 360 }],
    guards: [
      { crew: ['condor', 'condor', 'vulture'], post: vec3(-500, 420, 2400) },
      { crew: ['condor', 'condor', 'vulture'], post: vec3(-3300, 1000, 1500) },
    ],
    wandererRoute: vec3(2400, 1100, 3200),
  },
  eggshells: {
    ...EMPTY,
    position: nextTo(planets.humpty, vec3(-0.78, 0.04, -0.624), 2.5),
    planet: 'humpty',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.99, 0, 0.14) },
    danger: 10,
    drift: {
      density: 0.18, loners: ['teacup', 'plate', 'hulk'],
      chance: 0.32, groups: ['teaset', 'graveyard'],
      sights: [{ group: 'teaset', yaw: 14, pitch: 9, distance: 560 }],
    },
    field: { axis: normalize(vec3(0.1, 1, 0.16)), thickness: 900, density: 0.46, mountains: 0.36, stones: 'shards', ore: 'cobalt', richness: 0.32 },
    peaks: [
      { yaw: 30, pitch: -10, distance: 900, radius: 280 },
      { yaw: -38, pitch: 12, distance: 1100, radius: 300 },
    ],
    landmarks: [{ kind: 'drill', position: vec3(-2150, 120, 760), heading: vec3(0.42, -0.08, -0.9) }],
    clearings: [
      { position: vec3(0, 60, 0), radius: 320 },
      { position: vec3(-2150, 120, 760), radius: 1250 },
    ],
    guards: [
      { crew: ['condor', 'condor', 'vulture', 'vulture'], post: vec3(-2100, 760, 300) },
      { crew: ['condor', 'condor', 'condor'], post: vec3(-1500, 300, -2900) },
    ],
  },
  sugarbowl: {
    ...EMPTY,
    position: nextTo(planets.sugar, vec3(-0.7, 0.03, -0.713), 2.6),
    planet: 'sugar',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.17, 0, -0.985) },
    danger: 12,
    drift: {
      density: 0.18, loners: ['spoon', 'teacup', 'spoon'],
      chance: 0.3, groups: ['teaset'],
      sights: [{ group: 'teaset', yaw: -14, pitch: 7, distance: 480 }],
    },
    field: { axis: normalize(vec3(-0.14, 1, 0.1)), thickness: 720, density: 0.36, mountains: 0.36, stones: 'cubes', ore: 'cobalt', richness: 0.36 },
    peaks: [
      { yaw: 36, pitch: 9, distance: 640, radius: 200 },
      { yaw: 20, pitch: -10, distance: 1800, radius: 300 },
    ],
    clearings: [{ position: vec3(0, 60, 0), radius: 300 }],
    guards: [{ crew: ['condor', 'condor'], post: vec3(-300, 300, -1900) }],
    giant: { kind: 'bonebreaker', around: vec3(500, 260, -4100) },
  },
} satisfies Record<string, PlaceSpec>
