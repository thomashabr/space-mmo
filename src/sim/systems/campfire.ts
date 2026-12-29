import { normalize, vec3 } from '../math.ts'
import { EMPTY, nextTo, type PlaceSpec, type PlanetBody } from './system.ts'

// A small red star with its planets huddled close around it.

export const planets = {
  cinder: { position: vec3(-380, 10, -190), radius: 30, axis: normalize(vec3(0.05, 1, 0.1)), ring: null },
  kettle: { position: vec3(620, -30, 560), radius: 44, axis: normalize(vec3(0.3, 1, -0.2)), ring: null },
  flint: { position: vec3(-900, 60, 1150), radius: 38, axis: normalize(vec3(-0.2, 1, 0.25)), ring: null },
} satisfies Record<string, PlanetBody>

export const places = {
  teahouse: {
    ...EMPTY,
    position: nextTo(planets.kettle, vec3(-0.847, -0.06, 0.528), 2.9),
    planet: 'kettle',
    arrival: { position: vec3(0, 40, 0), heading: vec3(-0.978, -0.02, -0.209) },
    danger: 1,
    drift: {
      density: 0.12, loners: ['lantern', 'crate', 'lantern'],
      chance: 0.2, groups: ['garland', 'spill'],
      sights: [
        { group: 'garland', yaw: 20, pitch: 6, distance: 430 },
        { group: 'garland', yaw: -26, pitch: 10, distance: 900 },
      ],
    },
    landmarks: [{ kind: 'station', position: vec3(-1040, -60, 330), heading: vec3(1, 0, -0.2) }],
    // Tea needs water more than anything else.
    market: { iron: 32, ice: 88, glass: 92, crystal: 184, nectar: 188, pearl: 222, cobalt: 248 },
  },
  shore: {
    ...EMPTY,
    position: nextTo(planets.cinder, vec3(-0.748, -0.06, 0.661), 2.6),
    planet: 'cinder',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.416, -0.02, 0.909) },
    danger: 3,
    drift: {
      density: 0.13, loners: ['fuel', 'pod', 'lantern', 'hulk'],
      chance: 0.26, groups: ['graveyard', 'spill', 'garland'],
      sights: [{ group: 'spill', yaw: 12, pitch: 6, distance: 640 }],
    },
    field: { axis: normalize(vec3(0.1, 1, -0.12)), thickness: 460, density: 0.52, mountains: 0.34, ore: 'glass', richness: 0.38 },
    peaks: [
      { yaw: -40, pitch: -9, distance: 620, radius: 205 },
      { yaw: -20, pitch: 13, distance: 2300, radius: 360 },
    ],
    clearings: [{ position: vec3(0, 60, 0), radius: 300 }],
    guards: [
      { crew: ['vulture', 'vulture', 'condor'], post: vec3(-1400, 120, 2330) },
      { crew: ['vulture', 'vulture'], post: vec3(1150, 310, 3270) },
    ],
    scorching: true,
  },
  quarry: {
    ...EMPTY,
    position: nextTo(planets.flint, vec3(-0.864, -0.06, -0.5), 2.7),
    planet: 'flint',
    arrival: { position: vec3(0, 80, 0), heading: vec3(-0.469, -0.02, -0.883) },
    danger: 3,
    drift: {
      density: 0.16, loners: ['crate', 'fuel', 'hulk'],
      chance: 0.3, groups: ['depot', 'spill', 'graveyard'],
      sights: [{ group: 'depot', yaw: -14, pitch: -5, distance: 700 }],
    },
    field: { axis: normalize(vec3(-0.1, 1, 0.08)), thickness: 340, density: 0.9, mountains: 0.55, ore: 'iron', richness: 0.36 },
    peaks: [
      { yaw: 42, pitch: 10, distance: 600, radius: 215 },
      { yaw: 25, pitch: -9, distance: 1600, radius: 300 },
      { yaw: -9, pitch: 15, distance: 2700, radius: 340 },
    ],
    clearings: [{ position: vec3(0, 80, 0), radius: 340 }],
    guards: [
      { crew: ['vulture', 'vulture', 'vulture'], post: vec3(-780, 100, -2530) },
      { crew: ['condor', 'vulture'], post: vec3(-3000, 200, -2030) },
    ],
    wandererRoute: vec3(-290, 1000, -4600),
  },
  tinderbox: {
    ...EMPTY,
    position: nextTo(planets.kettle, vec3(-0.827, -0.454, -0.332), 2.7),
    planet: 'kettle',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-1, -0.02, 0) },
    danger: 2,
  },
} satisfies Record<string, PlaceSpec>
