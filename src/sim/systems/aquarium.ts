import { normalize, vec3 } from '../math.ts'
import { EMPTY, nextTo, type PlaceSpec, type PlanetBody } from './system.ts'

// Everything here floats in gas as blue as the sea, and nobody has ever cleaned it.

export const planets = {
  goldfish: { position: vec3(2700, -90, -1900), radius: 64, axis: normalize(vec3(0.18, 1, 0.3)), ring: null },
  bubble: { position: vec3(-2300, 60, -1500), radius: 42, axis: normalize(vec3(-0.1, 1, 0.2)), ring: null },
  snail: { position: vec3(1300, 180, 4200), radius: 58, axis: normalize(vec3(-0.44, 0.86, 0.22)), ring: { inner: 1.3, outer: 2.5 } },
} satisfies Record<string, PlanetBody>

export const places = {
  castle: {
    ...EMPTY,
    position: nextTo(planets.goldfish, vec3(0.55, -0.05, -0.834), 2.85),
    planet: 'goldfish',
    arrival: { position: vec3(0, 40, 0), heading: vec3(-0.12, -0.02, -1) },
    danger: 1,
    drift: {
      density: 0.14, loners: ['jelly', 'bottle', 'crate'],
      chance: 0.24, groups: ['shoal', 'flight', 'spill'],
      sights: [
        { group: 'shoal', yaw: 24, pitch: 8, distance: 480 },
        { group: 'flight', yaw: 6, pitch: 15, distance: 1200 },
      ],
    },
    landmarks: [{ kind: 'station', position: vec3(-560, -40, -1010), heading: vec3(0.5, 0, 1) }],
    // Divers need metal and warm lamps. Pearls they have in abundance.
    market: { iron: 58, ice: 46, glass: 138, crystal: 170, nectar: 172, pearl: 196, cobalt: 262 },
  },
  oysters: {
    ...EMPTY,
    position: nextTo(planets.bubble, vec3(-0.92, -0.06, -0.387), 2.65),
    planet: 'bubble',
    arrival: { position: vec3(0, 80, 0), heading: vec3(-0.42, -0.02, -0.907) },
    danger: 5,
    drift: {
      density: 0.18, loners: ['jelly', 'bottle', 'manta'],
      chance: 0.34, groups: ['shoal', 'flight'],
      sights: [{ group: 'shoal', yaw: -9, pitch: 5, distance: 470 }],
    },
    field: { axis: normalize(vec3(0.16, 1, 0.08)), thickness: 560, density: 0.55, mountains: 0.4, stones: 'corals', ore: 'pearl', richness: 0.3 },
    peaks: [
      { yaw: 37, pitch: -13, distance: 640, radius: 215 },
      { yaw: 14, pitch: 9, distance: 2200, radius: 360 },
      { yaw: -30, pitch: -8, distance: 2500, radius: 330 },
    ],
    clearings: [{ position: vec3(0, 80, 0), radius: 330 }],
    guards: [
      { crew: ['condor', 'vulture', 'vulture'], post: vec3(-900, 260, -2400) },
      { crew: ['vulture', 'vulture', 'vulture'], post: vec3(1900, 420, -2500) },
    ],
    wandererRoute: vec3(-3300, 800, -1300),
  },
  whalefall: {
    ...EMPTY,
    position: nextTo(planets.snail, vec3(0.31, 0.03, 0.95), 2.9),
    planet: 'snail',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.36, 0, 0.933) },
    danger: 7,
    drift: {
      density: 0.16, loners: ['jelly', 'pod', 'jelly'],
      chance: 0.34, groups: ['shoal', 'flight', 'shoal'],
      sights: [{ group: 'shoal', yaw: 12, pitch: 12, distance: 900 }],
    },
    field: { axis: normalize(vec3(-0.08, 1, 0.12)), thickness: 420, density: 0.26, mountains: 0.22, stones: 'corals', ore: 'pearl', richness: 0.34 },
    peaks: [{ yaw: 38, pitch: -14, distance: 700, radius: 185 }],
    landmarks: [{ kind: 'whale', position: vec3(-760, 40, 2300), heading: vec3(0.82, 0.05, -0.57) }],
    clearings: [
      { position: vec3(0, 60, 0), radius: 300 },
      { position: vec3(-760, 40, 2300), radius: 1350 },
    ],
    guards: [
      { crew: ['condor', 'condor', 'vulture'], post: vec3(-1500, 520, 3000) },
      { crew: ['condor', 'vulture', 'vulture'], post: vec3(2100, 340, 2600) },
    ],
  },
  deepend: {
    ...EMPTY,
    // Far below everything else, where hardly any light arrives
    position: vec3(-3600, -1500, 5200),
    arrival: { position: vec3(0, 120, 0), heading: vec3(0.5, -0.04, -0.865) },
    danger: 10,
    drift: {
      density: 0.2, loners: ['jelly', 'manta', 'bottle', 'hulk'],
      chance: 0.4, groups: ['shoal', 'flight', 'graveyard'],
      sights: [{ group: 'shoal', yaw: 12, pitch: -7, distance: 430 }],
    },
    field: { axis: normalize(vec3(0.1, 1, -0.14)), thickness: 900, density: 0.44, mountains: 0.5, stones: 'corals', ore: 'pearl', richness: 0.36 },
    peaks: [
      { yaw: -33, pitch: 7, distance: 620, radius: 230 },
      { yaw: 31, pitch: -12, distance: 900, radius: 250 },
      { yaw: 8, pitch: 10, distance: 2100, radius: 390 },
    ],
    clearings: [{ position: vec3(0, 120, 0), radius: 340 }],
    guards: [
      { crew: ['condor', 'condor', 'vulture', 'vulture'], post: vec3(1300, 260, -2300) },
      { crew: ['condor', 'condor', 'condor'], post: vec3(3500, 600, -1700) },
    ],
    wandererRoute: vec3(-1700, 900, -4000),
  },
} satisfies Record<string, PlaceSpec>
