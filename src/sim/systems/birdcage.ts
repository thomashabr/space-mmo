import { normalize, vec3 } from '../math.ts'
import { EMPTY, nextTo, type PlaceSpec, type PlanetBody } from './system.ts'

// A star that somebody has locked into a cage. Its planets are named after birds.

export const planets = {
  canary: { position: vec3(2300, 40, 1700), radius: 46, axis: normalize(vec3(0.22, 1, -0.16)), ring: null },
  budgie: { position: vec3(-1500, -120, 3300), radius: 60, axis: normalize(vec3(-0.3, 1, 0.2)), ring: null },
  cuckoo: { position: vec3(-4100, 240, -2300), radius: 94, axis: normalize(vec3(0.38, 0.9, 0.2)), ring: { inner: 1.36, outer: 2.2 } },
} satisfies Record<string, PlanetBody>

export const places = {
  birdseed: {
    ...EMPTY,
    position: nextTo(planets.canary, vec3(0.62, -0.06, 0.782), 2.7),
    planet: 'canary',
    arrival: { position: vec3(0, 80, 0), heading: vec3(-0.03, -0.02, 1) },
    danger: 4,
    drift: {
      density: 0.2, loners: ['feather', 'dandelion', 'bell'],
      chance: 0.36, groups: ['moult', 'fluff', 'chime'],
      sights: [
        { group: 'fluff', yaw: -10, pitch: 5, distance: 440 },
        { group: 'moult', yaw: 18, pitch: -8, distance: 640 },
      ],
    },
    field: { axis: normalize(vec3(-0.12, 1, 0.14)), thickness: 620, density: 0.44, mountains: 0.34, stones: 'seeds', ore: 'nectar', richness: 0.3 },
    peaks: [
      { yaw: 34, pitch: 10, distance: 620, radius: 210 },
      { yaw: -24, pitch: -9, distance: 1500, radius: 300 },
      { yaw: 9, pitch: 12, distance: 3000, radius: 400 },
    ],
    clearings: [{ position: vec3(0, 80, 0), radius: 320 }],
    guards: [
      { crew: ['condor', 'vulture', 'vulture'], post: vec3(-500, 240, 2500) },
      { crew: ['vulture', 'vulture', 'vulture'], post: vec3(-2900, 420, 1500) },
    ],
    wandererRoute: vec3(2900, 700, 2300),
  },
  lostkey: {
    ...EMPTY,
    position: nextTo(planets.cuckoo, vec3(-0.94, 0.02, 0.34), 2.75),
    planet: 'cuckoo',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.44, 0.02, 0.898) },
    danger: 6,
    drift: {
      density: 0.18, loners: ['feather', 'bell', 'dandelion'],
      chance: 0.34, groups: ['moult', 'chime', 'fluff'],
      sights: [{ group: 'chime', yaw: 16, pitch: -7, distance: 560 }],
    },
    field: { axis: normalize(vec3(0.1, 1, -0.2)), thickness: 760, density: 0.24, mountains: 0.24, stones: 'seeds', ore: 'nectar', richness: 0.3 },
    peaks: [{ yaw: -40, pitch: -12, distance: 760, radius: 190 }],
    landmarks: [{ kind: 'key', position: vec3(-900, 60, 2150), heading: vec3(0.9, 0.26, 0.36) }],
    clearings: [
      { position: vec3(0, 60, 0), radius: 300 },
      { position: vec3(-900, 60, 2150), radius: 1150 },
    ],
    guards: [
      { crew: ['condor', 'condor', 'vulture'], post: vec3(-1500, 460, 2500) },
      { crew: ['condor', 'vulture', 'vulture'], post: vec3(2300, 300, 2700) },
    ],
  },
  opendoor: {
    ...EMPTY,
    // Right in front of the door that somebody has left open
    position: vec3(330, 70, -290),
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.86, -0.1, 0.5) },
    danger: 9,
    drift: {
      density: 0.16, loners: ['feather', 'hulk', 'pod'],
      chance: 0.3, groups: ['moult', 'graveyard'],
      sights: [{ group: 'moult', yaw: -12, pitch: -5, distance: 440 }],
    },
    field: { axis: normalize(vec3(0.24, 1, 0.1)), thickness: 460, density: 0.34, mountains: 0.3, ore: 'nectar', richness: 0.34 },
    peaks: [
      { yaw: 40, pitch: -8, distance: 640, radius: 180 },
      { yaw: -34, pitch: 5, distance: 1700, radius: 280 },
    ],
    clearings: [{ position: vec3(0, 60, 0), radius: 300 }],
    guards: [
      { crew: ['condor', 'condor', 'vulture'], post: vec3(-2100, 120, 1300) },
      { crew: ['condor', 'condor', 'vulture', 'vulture'], post: vec3(-900, 500, 3500) },
    ],
    scorching: true,
  },
} satisfies Record<string, PlaceSpec>
