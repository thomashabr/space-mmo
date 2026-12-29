import { addScaled, normalize, vec3 } from '../math.ts'
import { EMPTY, nextTo, type PlaceSpec, type PlanetBody } from './system.ts'

// Home: a calm yellow star and five planets named after gems.

export const planets = {
  obsidian: { position: vec3(260, 30, 870), radius: 34, axis: normalize(vec3(0.1, 1, 0.05)), ring: null },
  jade: { position: vec3(2200, -60, -1650), radius: 54, axis: normalize(vec3(0.36, 1, 0.2)), ring: null },
  carnelian: { position: vec3(-3800, 100, 900), radius: 40, axis: normalize(vec3(-0.25, 1, 0.3)), ring: null },
  amber: { position: vec3(-3000, 180, -5600), radius: 69, axis: normalize(vec3(0.35, 0.93, 0.1286)), ring: { inner: 1.24, outer: 2.36 } },
  opal: { position: vec3(6100, -300, -6900), radius: 46, axis: normalize(vec3(-0.5, 1, -0.2)), ring: null },
} satisfies Record<string, PlanetBody>

export const places = {
  chandelier: {
    ...EMPTY,
    // The city turns its back to the largest planet, so that the ring of Amber stands behind its towers.
    position: nextTo(planets.amber, vec3(-0.36, 0.1, -0.93), 5.2),
    planet: 'amber',
    arrival: { position: vec3(0, 40, 0), heading: vec3(0, 0, -1) },
    danger: 1,
    landmarks: [{ kind: 'city', position: vec3(0, -160, -8600), heading: vec3(0, 0, 1) }],
  },
  harbor: {
    ...EMPTY,
    position: nextTo(planets.jade, vec3(0.15, -0.07, -0.98), 2.95),
    planet: 'jade',
    arrival: { position: vec3(0, 40, 600), heading: vec3(0, 0, -1) },
    danger: 1,
    drift: {
      density: 0.1, loners: ['crate', 'satellite', 'pod'],
      chance: 0.12, groups: ['spill', 'train'],
      sights: [
        { group: 'train', yaw: 30, pitch: 12, distance: 800 },
        { group: 'spill', yaw: -52, pitch: -8, distance: 640 },
      ],
    },
    landmarks: [
      { kind: 'station', position: vec3(-620, -60, -900), heading: vec3(0.5, 0, 1) },
      { kind: 'gate', position: vec3(760, 160, -2900), heading: vec3(-0.2, 0, 1) },
    ],
    // Its yards build ships, which takes metal and a lot of windows.
    market: { iron: 44, ice: 52, glass: 124, crystal: 176, nectar: 150, pearl: 205, cobalt: 296 },
  },
  belt: {
    ...EMPTY,
    position: vec3(-1500, 40, -3950),
    arrival: { position: vec3(0, 120, 0), heading: vec3(-0.5, -0.04, -0.86) },
    danger: 1,
    drift: {
      density: 0.16, loners: ['crate', 'hulk', 'fuel', 'satellite'],
      chance: 0.3, groups: ['spill', 'depot', 'graveyard'],
      sights: [
        { group: 'spill', yaw: 8, pitch: -6, distance: 620 },
        { group: 'depot', yaw: -16, pitch: 4, distance: 1250 },
      ],
    },
    field: { axis: normalize(vec3(0.12, 1, -0.08)), thickness: 420, density: 0.62, mountains: 0.5, ore: 'iron', richness: 0.32 },
    peaks: [
      { yaw: -37, pitch: 9, distance: 560, radius: 215 },
      { yaw: 36, pitch: -13, distance: 820, radius: 235 },
      { yaw: 13, pitch: 12, distance: 2300, radius: 400 },
      { yaw: -16, pitch: -9, distance: 2900, radius: 420 },
      { yaw: 36, pitch: 9, distance: 3900, radius: 430 },
    ],
    clearings: [{ position: vec3(0, 120, 0), radius: 420 }],
    guards: [
      { crew: ['vulture', 'vulture'], post: vec3(-1900, 160, -2700) },
      { crew: ['vulture', 'vulture', 'vulture'], post: vec3(2600, 60, -3400) },
    ],
    wandererRoute: vec3(-1500, 1150, -4300),
  },
  rings: {
    ...EMPTY,
    // A little above the ring, which from here reaches to the horizon like a plain.
    position: addScaled(nextTo(planets.amber, vec3(0.21, 0.056, -0.976), 2.12), planets.amber.axis, 7),
    planet: 'amber',
    arrival: { position: vec3(0, 420, 0), heading: vec3(0.02, -0.06, -1) },
    danger: 2,
    drift: {
      density: 0.16, loners: ['snowflake', 'snowflake', 'satellite', 'comet'],
      chance: 0.3, groups: ['flurry', 'flurry', 'comets'],
      sights: [
        { group: 'flurry', yaw: 14, pitch: -9, distance: 520 },
        { group: 'comets', yaw: -14, pitch: 12, distance: 1900 },
      ],
    },
    field: { axis: planets.amber.axis, thickness: 260, density: 0.85, mountains: 0.16, ore: 'ice', richness: 0.34 },
    peaks: [
      { yaw: -38, pitch: 4, distance: 640, radius: 190 },
      { yaw: -21, pitch: -7, distance: 2100, radius: 260 },
    ],
    clearings: [{ position: vec3(0, 420, 0), radius: 360 }],
    guards: [
      { crew: ['vulture', 'vulture', 'vulture'], post: vec3(300, 260, -2300) },
      { crew: ['vulture', 'condor'], post: vec3(-3100, 1200, -2600) },
    ],
    wandererRoute: vec3(1500, 900, -4000),
  },
  forge: {
    ...EMPTY,
    position: nextTo(planets.obsidian, vec3(-0.938, -0.08, -0.338), 2.7),
    planet: 'obsidian',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.749, -0.03, -0.654) },
    danger: 3,
    drift: {
      density: 0.12, loners: ['fuel', 'hulk', 'satellite'],
      chance: 0.24, groups: ['graveyard', 'depot'],
      sights: [{ group: 'graveyard', yaw: -20, pitch: -6, distance: 860 }],
    },
    field: { axis: normalize(vec3(0.037, 1, 0.247)), thickness: 520, density: 0.45, mountains: 0.34, ore: 'glass', richness: 0.36 },
    peaks: [
      { yaw: 45, pitch: -15, distance: 640, radius: 170 },
      { yaw: 11, pitch: 13, distance: 2600, radius: 360 },
    ],
    clearings: [{ position: vec3(0, 60, 0), radius: 300 }],
    guards: [{ crew: ['vulture', 'vulture', 'condor'], post: vec3(-2740, 200, -2500) }],
    scorching: true,
  },
  edge: {
    ...EMPTY,
    position: nextTo(planets.opal, vec3(-0.533, 0.1, -0.84), 2.6),
    planet: 'opal',
    arrival: { position: vec3(0, 80, 0), heading: vec3(-0.18, -0.02, -0.98) },
    danger: 4,
    drift: {
      density: 0.14, loners: ['pod', 'crate', 'jelly', 'hulk'],
      chance: 0.26, groups: ['shoal', 'spill', 'flight'],
      sights: [{ group: 'shoal', yaw: -28, pitch: 8, distance: 620 }],
    },
    field: { axis: normalize(vec3(0.3, 1, 0.1)), thickness: 640, density: 0.26, mountains: 0.26, ore: 'crystal', richness: 0.38 },
    peaks: [
      { yaw: 41, pitch: 9, distance: 640, radius: 215 },
      { yaw: 25, pitch: -8, distance: 2300, radius: 300 },
    ],
    landmarks: [{ kind: 'wreck', position: vec3(-260, -90, -2500), heading: vec3(0.9, 0.12, 0.42) }],
    clearings: [
      { position: vec3(0, 80, 0), radius: 300 },
      { position: vec3(-260, -90, -2500), radius: 620 },
    ],
    guards: [{ crew: ['condor', 'vulture', 'vulture'], post: vec3(3400, 300, -3800) }],
    wandererRoute: vec3(3600, 500, -1500),
  },
  nest: {
    ...EMPTY,
    position: nextTo(planets.carnelian, vec3(-0.578, -0.03, -0.815), 2.5),
    planet: 'carnelian',
    arrival: { position: vec3(0, 60, 0), heading: vec3(-0.233, 0.02, -0.967) },
    danger: 5,
    drift: {
      density: 0.16, loners: ['hulk', 'crate', 'fuel'],
      chance: 0.3, groups: ['graveyard', 'depot', 'spill'],
      sights: [{ group: 'graveyard', yaw: -30, pitch: -8, distance: 820 }],
    },
    field: { axis: normalize(vec3(-0.153, 1, 0.163)), thickness: 700, density: 0.2, mountains: 0.28, ore: 'iron', richness: 0.36 },
    peaks: [
      { yaw: 41, pitch: 11, distance: 620, radius: 205 },
      { yaw: 27, pitch: -9, distance: 1700, radius: 270 },
    ],
    clearings: [{ position: vec3(0, 60, 0), radius: 300 }],
    guards: [{ crew: ['vulture', 'vulture'], post: vec3(-180, 260, -1830) }],
    giant: { kind: 'bonebreaker', around: vec3(-820, 200, -3900) },
  },
} satisfies Record<string, PlaceSpec>
