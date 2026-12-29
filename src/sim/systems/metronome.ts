import { normalize, vec3 } from '../math.ts'
import { EMPTY, nextTo, type PlaceSpec, type PlanetBody } from './system.ts'

// What an exploded star left behind: a pulsar that keeps the beat and two dead worlds.

export const planets = {
  tick: { position: vec3(700, 20, -500), radius: 30, axis: normalize(vec3(0.1, 1, -0.3)), ring: null },
  tock: { position: vec3(-1300, -40, 900), radius: 34, axis: normalize(vec3(-0.4, 1, 0.1)), ring: null },
} satisfies Record<string, PlanetBody>

export const places = {
  downbeat: {
    ...EMPTY,
    position: nextTo(planets.tick, vec3(0.2, -0.06, 0.978), 2.6),
    planet: 'tick',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.476, -0.02, 0.879) },
    danger: 8,
    drift: {
      density: 0.16, loners: ['gear', 'satellite', 'gear'],
      chance: 0.32, groups: ['clockwork', 'graveyard', 'clockwork'],
      sights: [{ group: 'clockwork', luck: 11, yaw: -14, pitch: 6, distance: 520 }],
    },
    field: { axis: normalize(vec3(-0.1, 1, 0.1)), thickness: 520, density: 0.46, mountains: 0.34, ore: 'crystal', richness: 0.4 },
    peaks: [
      { yaw: 42, pitch: -15, distance: 620, radius: 190 },
      { yaw: -9, pitch: 14, distance: 2400, radius: 340 },
    ],
    clearings: [{ position: vec3(0, 60, 0), radius: 300 }],
    guards: [
      { crew: ['condor', 'condor', 'vulture'], post: vec3(-1410, 160, 2190) },
      { crew: ['condor', 'vulture', 'vulture', 'vulture'], post: vec3(500, 320, 3690) },
    ],
    scorching: true,
  },
  silence: {
    ...EMPTY,
    position: nextTo(planets.tock, vec3(0.596, -0.06, 0.8), 2.6),
    planet: 'tock',
    arrival: { position: vec3(0, 60, 0), heading: vec3(0.918, -0.02, 0.396) },
    danger: 9,
    drift: {
      density: 0.14, loners: ['gear', 'hulk', 'pod'],
      chance: 0.28, groups: ['clockwork', 'graveyard'],
      sights: [{ group: 'clockwork', yaw: 18, pitch: -7, distance: 640 }],
    },
    field: { axis: normalize(vec3(0.2, 1, 0.1)), thickness: 560, density: 0.28, mountains: 0.26, ore: 'glass', richness: 0.4 },
    peaks: [
      { yaw: -41, pitch: 10, distance: 620, radius: 205 },
      { yaw: -15, pitch: -11, distance: 2100, radius: 300 },
    ],
    landmarks: [{ kind: 'wreck', position: vec3(2090, -100, 1230), heading: vec3(0.5, -0.1, 0.86) }],
    clearings: [
      { position: vec3(0, 60, 0), radius: 300 },
      { position: vec3(2090, -100, 1230), radius: 620 },
    ],
    guards: [
      { crew: ['condor', 'condor', 'condor'], post: vec3(3620, 260, -70) },
      { crew: ['condor', 'condor', 'vulture'], post: vec3(1180, 420, 2580) },
    ],
    wandererRoute: vec3(4300, 1100, 2600),
  },
  offbeat: {
    ...EMPTY,
    position: nextTo(planets.tock, vec3(0.529, -0.454, -0.717), 2.7),
    planet: 'tock',
    arrival: { position: vec3(0, 60, 0), heading: vec3(0.249, -0.02, -0.969) },
    danger: 2,
  },
} satisfies Record<string, PlaceSpec>
