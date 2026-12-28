import { addScaled, normalize, vec3 } from '../math.ts'
import { EMPTY, nextTo, type PlaceSpec, type PlanetBody } from './system.ts'

// Two suns dancing around each other, seen from far enough away to shine as one.

export const planets = {
  alto: { position: vec3(3300, 40, -2100), radius: 42, axis: normalize(vec3(0.24, 1, 0.12)), ring: null },
  basso: { position: vec3(-4600, -200, -3800), radius: 84, axis: normalize(vec3(-0.26, 0.95, -0.18)), ring: { inner: 1.3, outer: 2.2 } },
} satisfies Record<string, PlanetBody>

export const places = {
  stage: {
    ...EMPTY,
    position: nextTo(planets.alto, vec3(-0.77, -0.06, -0.635), 2.6),
    planet: 'alto',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.999, -0.02, -0.027) },
    danger: 7,
    field: { axis: normalize(vec3(0.12, 1, -0.16)), thickness: 640, density: 0.34, mountains: 0.3, ore: 'glass', richness: 0.32 },
    peaks: [
      { yaw: -42, pitch: -17, distance: 620, radius: 170 },
      { yaw: 24, pitch: 14, distance: 2100, radius: 300 },
    ],
    clearings: [{ position: vec3(0, 60, 0), radius: 300 }],
    guards: [{ crew: ['condor', 'vulture'], post: vec3(-1900, 260, 150) }],
    giant: { kind: 'bonebreaker', around: vec3(-3980, 160, -610) },
  },
  pit: {
    ...EMPTY,
    position: addScaled(nextTo(planets.basso, vec3(0.608, 0.05, -0.791), 1.98), planets.basso.axis, 7),
    planet: 'basso',
    arrival: { position: vec3(0, 420, 0), heading: vec3(0.825, -0.05, -0.565) },
    danger: 6,
    field: { axis: planets.basso.axis, thickness: 280, density: 1.6, mountains: 0.4, ore: 'crystal', richness: 0.26 },
    peaks: [
      { yaw: 42, pitch: 6, distance: 640, radius: 195 },
      { yaw: 26, pitch: -11, distance: 2000, radius: 250 },
    ],
    clearings: [{ position: vec3(0, 420, 0), radius: 360 }],
    guards: [
      { crew: ['condor', 'condor', 'vulture'], post: vec3(1890, 320, -1660) },
      { crew: ['condor', 'vulture', 'vulture'], post: vec3(3830, 1100, 280) },
    ],
    wandererRoute: vec3(3300, 1200, -3000),
  },
  crescendo: {
    ...EMPTY,
    position: nextTo(planets.basso, vec3(0.832, -0.454, 0.319), 2.7),
    planet: 'basso',
    arrival: { position: vec3(0, 60, 0), heading: vec3(1, -0.02, 0) },
    danger: 2,
  },
} satisfies Record<string, PlaceSpec>
