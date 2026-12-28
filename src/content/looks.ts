// What stars, skies, planets and places look like. Where everything lies and what can
// happen there belongs to src/sim/systems, names and texts to galaxy.ts.

import type { Loot, Ore, PlaceId, PlanetId, SystemId } from '../sim/types.ts'

/** A ball of light with a corona. `size` compares it to the radius the rules know. */
export interface SunLook {
  color: string
  corona: string
  size: number
}

export interface SystemLook {
  /** Color of the light that falls on ships, rocks and planets. */
  light: string
  /** Kilometers from the star at which it shines with normal strength. */
  reach: number
  /** One sun, or two that circle each other. The pulsar and the black hole are drawn by files of their own. */
  suns: SunLook[]
  /** What the star does apart from shining. */
  special: 'pulsar' | 'hole' | null
  /** Rocks or dust all around the star, kilometers from it. */
  belt: { kind: 'rocks' | 'dust'; from: number; to: number; height: number; color: string } | null
  /** Share of the light that the clouds throw back into the shade. */
  fill: number
}

export const SYSTEM_LOOKS: Record<SystemId, SystemLook> = {
  jewelbox: {
    light: '#ffeccf',
    reach: 3600,
    suns: [{ color: '#fff1dc', corona: '#ffb76b', size: 1 }],
    special: null,
    belt: { kind: 'rocks', from: 3600, to: 4850, height: 60, color: '#c8a982' },
    fill: 0.6,
  },
  campfire: {
    light: '#ffc79c',
    reach: 1100,
    suns: [{ color: '#ff8a4a', corona: '#ff4a1c', size: 1 }],
    special: null,
    belt: null,
    fill: 0.6,
  },
  nursery: {
    light: '#ffd8b4',
    reach: 2200,
    suns: [{ color: '#ffe0bd', corona: '#ff8a5c', size: 1 }],
    special: null,
    belt: { kind: 'dust', from: 420, to: 4600, height: 0, color: '#c08a64' },
    fill: 0.6,
  },
  lighthouse: {
    light: '#b4ceff',
    reach: 5600,
    suns: [{ color: '#a9c8ff', corona: '#4f86ff', size: 1 }],
    special: null,
    belt: null,
    fill: 0.55,
  },
  duet: {
    light: '#ffeed2',
    reach: 4800,
    suns: [
      { color: '#ffc572', corona: '#ff8a34', size: 1 },
      { color: '#c4d9ff', corona: '#6f9cff', size: 0.52 },
    ],
    special: null,
    belt: null,
    fill: 0.32,
  },
  metronome: {
    light: '#c9d6ff',
    reach: 1250,
    suns: [{ color: '#dfe8ff', corona: '#5f8cff', size: 1 }],
    special: 'pulsar',
    belt: null,
    fill: 0.3,
  },
  maw: {
    light: '#ffb47a',
    reach: 1000,
    suns: [],
    special: 'hole',
    belt: null,
    fill: 0.9,
  },
}

export type SurfaceKind = 'living' | 'desert' | 'lava' | 'ice' | 'gas'

export interface PlanetLook {
  /** Which painter draws it, see src/render/space/surfaces.ts. */
  surface: SurfaceKind
  /** Exactly eight colors. The painters say what each of them is for. */
  palette: string[]
  seed: number
  /** `density` 0 is a bare rock, 1 a thick glowing rim. */
  air: { color: string; density: number }
  /** How deep mountains and craters look along the edge of night. */
  relief: number
  /** What shines by itself on the night side: lava or cities. */
  glow: string
  /** Light the day side throws on ships close to it. */
  shine: string
  /** Clean ice and dirt, for planets that have a ring. */
  ring?: { ice: string; dirt: string }
}

const DARK = '#000000'

export const PLANET_LOOKS: Record<PlanetId, PlanetLook> = {
  obsidian: {
    surface: 'lava',
    palette: ['#0d0b0a', '#292320', '#463a32', '#1b1210', '#5c3a26', '#2b211c', '#6e655c', '#120d0b'],
    seed: 4,
    air: { color: '#ff8a4a', density: 0.22 },
    relief: 0.02,
    glow: '#ff5714',
    shine: '#7a4028',
  },
  jade: {
    surface: 'living',
    palette: ['#03132b', '#0e4256', '#1c3a1c', '#4d6231', '#a5885a', '#5d5245', '#e9f0f4', '#ffffff'],
    seed: 17,
    air: { color: '#7cb8ff', density: 1 },
    relief: 0.016,
    glow: '#ffbf6e',
    shine: '#8fb4d8',
  },
  carnelian: {
    surface: 'desert',
    palette: ['#d9a578', '#b86a38', '#7e3a1d', '#33211c', '#e2b489', '#6a2d18', '#efe7de', '#c88a5c'],
    seed: 9,
    air: { color: '#e8a878', density: 0.42 },
    relief: 0.022,
    glow: DARK,
    shine: '#c07444',
  },
  amber: {
    surface: 'gas',
    palette: ['#d9c49c', '#b98a52', '#93602f', '#cbab7a', '#7a4526', '#b07f48', '#d4bd93', '#5f3822'],
    seed: 11,
    air: { color: '#f3d2a0', density: 0.55 },
    relief: 0,
    glow: DARK,
    shine: '#d8b27c',
    ring: { ice: '#e9dcc4', dirt: '#7d6a54' },
  },
  opal: {
    surface: 'ice',
    palette: ['#c4cdd2', '#93adbc', '#5c7f98', '#4f3a30', '#5f9c9d', '#b58d92', '#dfe5e6', '#7d7062'],
    seed: 23,
    air: { color: '#c4e6ff', density: 0.38 },
    relief: 0.013,
    glow: DARK,
    shine: '#b9d2e0',
  },

  /** Burnt out long ago, nothing but ash and slag. */
  cinder: {
    surface: 'desert',
    palette: ['#a89a90', '#6b5f58', '#3a322e', '#181413', '#7d5a48', '#2f1f19', '#b5aaa1', '#574b45'],
    seed: 41,
    air: { color: '#ff9a70', density: 0.06 },
    relief: 0.026,
    glow: DARK,
    shine: '#6e4a3c',
  },
  /** Warm seas under a red star, where leaves are almost black. */
  kettle: {
    surface: 'living',
    palette: ['#062a30', '#1d7470', '#2c1b30', '#5d3346', '#a37a62', '#4d4444', '#f4ebe4', '#ffffff'],
    seed: 52,
    air: { color: '#ffb193', density: 1 },
    relief: 0.014,
    glow: '#ffd08a',
    shine: '#c08a78',
  },
  flint: {
    surface: 'desert',
    palette: ['#b4bac0', '#7d858d', '#4e565e', '#262b31', '#8f969d', '#3a4249', '#e8edf0', '#969da4'],
    seed: 63,
    air: { color: '#c8d4e2', density: 0.14 },
    relief: 0.026,
    glow: DARK,
    shine: '#8d8784',
  },

  marble: {
    surface: 'gas',
    palette: ['#efe8dc', '#cfc3b2', '#8d847c', '#ddd3c5', '#57524f', '#b9ab9b', '#f4eee4', '#78706a'],
    seed: 27,
    air: { color: '#ffe6cc', density: 0.5 },
    relief: 0,
    glow: DARK,
    shine: '#d6c6b4',
  },
  /** Still hot from being made. */
  rattle: {
    surface: 'gas',
    palette: ['#eebc9d', '#cd8163', '#8f493a', '#dda688', '#56252a', '#ba694e', '#f3cfb4', '#733630'],
    seed: 36,
    air: { color: '#ffb48f', density: 0.55 },
    relief: 0,
    glow: DARK,
    shine: '#cf8e70',
    ring: { ice: '#f2dccd', dirt: '#8c5c4b' },
  },

  /** Bleached by the light of a giant. */
  driftwood: {
    surface: 'desert',
    palette: ['#e6c691', '#c4935a', '#8c6240', '#46301f', '#d9b07a', '#6a452b', '#fff2dc', '#a9804f'],
    seed: 74,
    air: { color: '#cfe0ff', density: 0.3 },
    relief: 0.02,
    glow: DARK,
    shine: '#c4c0b8',
  },
  skerry: {
    surface: 'living',
    palette: ['#04182c', '#0c5168', '#2a4a36', '#66764f', '#9a9880', '#41474b', '#f5f9fc', '#ffffff'],
    seed: 88,
    air: { color: '#6fa8ff', density: 1 },
    relief: 0.02,
    glow: DARK,
    shine: '#86a8d8',
  },
  foghorn: {
    surface: 'gas',
    palette: ['#b4cbd8', '#7da0b6', '#456f8c', '#96b4c6', '#2a4b69', '#628aa4', '#cbdce6', '#375d7a'],
    seed: 45,
    air: { color: '#b0d2ff', density: 0.6 },
    relief: 0,
    glow: DARK,
    shine: '#8fb0cc',
    ring: { ice: '#e2ecf3', dirt: '#5c7284' },
  },

  /** Seas as dark as wine and golden plains. */
  alto: {
    surface: 'living',
    palette: ['#210a26', '#6d2c52', '#a9701f', '#dba53c', '#f0d79a', '#74543f', '#fff6ea', '#ffffff'],
    seed: 95,
    air: { color: '#ffc6d8', density: 0.9 },
    relief: 0.017,
    glow: '#ffd9a0',
    shine: '#d0a088',
  },
  basso: {
    surface: 'gas',
    palette: ['#dcc6b4', '#a37c7c', '#5c3b51', '#bb9c94', '#321f33', '#895d68', '#ead8c6', '#472c44'],
    seed: 58,
    air: { color: '#e8bcd0', density: 0.55 },
    relief: 0,
    glow: DARK,
    shine: '#a88490',
    ring: { ice: '#e8d6d0', dirt: '#5f4552' },
  },

  /** Cracked like glass by the beat of the pulsar, which still glows in the cracks. */
  tick: {
    surface: 'lava',
    palette: ['#0b0f16', '#1d2632', '#38475a', '#0c1626', '#2a4a66', '#18202b', '#8494a8', '#0a0e14'],
    seed: 19,
    air: { color: '#7fb0ff', density: 0.18 },
    relief: 0.022,
    glow: '#2f8cff',
    shine: '#3f5a80',
  },
  tock: {
    surface: 'ice',
    palette: ['#8b97a3', '#5f6d7a', '#33404d', '#0f1318', '#456470', '#6c5a6a', '#b4bfc9', '#2b2724'],
    seed: 14,
    air: { color: '#a8c4ff', density: 0.12 },
    relief: 0.016,
    glow: DARK,
    shine: '#6a7a90',
  },
}

/** Glow of a deposit and of the pieces that come out of it. */
export const ORE_COLORS: Record<Ore, string> = {
  iron: '#ff9447',
  ice: '#8fdcff',
  glass: '#ff4d1a',
  crystal: '#74f5cf',
}

/** Everything that can be picked up, in space and wherever it is counted. */
export const LOOT_COLORS: Record<Loot, string> = {
  ...ORE_COLORS,
  core: '#9fe8ff',
  spark: '#ffd27a',
  scrap: '#b4c3d1',
  coil: '#96a0ff',
  seed: '#ff8fe4',
  carats: '#f3f8ff',
  xp: '#c3ff86',
}

/** How a picture is developed, see src/render/darkroom.ts. */
export interface FilmLook {
  exposure: number
  /** 1 keeps colors as they are. */
  saturation: number
  contrast: number
  /** Light that spills over its edges. */
  glow: number
  /** Beams that burst past whatever stands in front of the star. */
  shafts: number
  /** Thin horizontal lines through bright lamps. */
  streak: number
}

export interface PlaceLook {
  rock: {
    light: string
    dark: string
    /** 0 is dry stone, 1 wet ice. */
    gloss: number
  }
  /** Share of gravel and fine dust around the ship, 0 to 1. */
  gravel: number
  dust: number
  /** Dust that hides whatever is far away: how much of it per meter, how suddenly it sets in and the most it may cover. */
  haze: { density: number; sudden: number; most: number }
  /** Share of the curtains of dust that hang between the rocks, 0 to 1. */
  curtains: number
  film: FilmLook
}

const BARE_ROCK = { light: '#8d8378', dark: '#3a342f', gloss: 0 }

/** Every system has a mood of its own, and its places only vary it. */
const FILMS = {
  amber: { exposure: 1.4, saturation: 0.94, contrast: 0.16, glow: 0.12, shafts: 0.5, streak: 0.04 },
  teal: { exposure: 1.4, saturation: 0.96, contrast: 0.18, glow: 0.13, shafts: 0.35, streak: 0.08 },
  crimson: { exposure: 1.35, saturation: 0.94, contrast: 0.18, glow: 0.13, shafts: 0.45, streak: 0.05 },
  steel: { exposure: 1.3, saturation: 0.95, contrast: 0.18, glow: 0.12, shafts: 0.35, streak: 0.08 },
  dunes: { exposure: 1.2, saturation: 0.98, contrast: 0.2, glow: 0.13, shafts: 0.2, streak: 0.12 },
  night: { exposure: 1.3, saturation: 0.96, contrast: 0.22, glow: 0.13, shafts: 0.15, streak: 0.12 },
  violet: { exposure: 1.35, saturation: 0.95, contrast: 0.18, glow: 0.15, shafts: 0.3, streak: 0.1 },
} satisfies Record<string, FilmLook>

/** Air so clear that one sees to the end of the world, and dust that swallows everything. */
const CLEAR = { density: 0.00004, sudden: 1, most: 0.8 }
const THIN = { density: 0.0001, sudden: 1.1, most: 0.88 }
const MISTY = { density: 0.0002, sudden: 1.2, most: 0.93 }
const DUSTY = { density: 0.00032, sudden: 1.05, most: 0.92 }
const THICK = { density: 0.00046, sudden: 1, most: 0.92 }
/** Makes a flagship look as far away and as large as it is, and leaves everything closer alone. */
const VAST = { density: 0.00019, sudden: 1.25, most: 0.93 }

export const PLACE_LOOKS: Record<PlaceId, PlaceLook> = {
  harbor: { rock: BARE_ROCK, gravel: 0, dust: 0.5, haze: THIN, curtains: 0.35, film: FILMS.amber },
  belt: { rock: { light: '#a58a6c', dark: '#33271f', gloss: 0.04 }, gravel: 0.8, dust: 0.9, haze: THICK, curtains: 1, film: FILMS.amber },
  rings: { rock: { light: '#d9d2c4', dark: '#6e6558', gloss: 0.7 }, gravel: 1, dust: 1, haze: DUSTY, curtains: 0.8, film: FILMS.amber },
  forge: { rock: { light: '#54463c', dark: '#171210', gloss: 0.35 }, gravel: 0.6, dust: 0.9, haze: MISTY, curtains: 0.7, film: { ...FILMS.amber, contrast: 0.22 } },
  edge: { rock: { light: '#c2c4bf', dark: '#4e4d4a', gloss: 0.5 }, gravel: 0.45, dust: 0.55, haze: THIN, curtains: 0.4, film: FILMS.amber },
  nest: { rock: { light: '#97623f', dark: '#38211a', gloss: 0.05 }, gravel: 0.5, dust: 0.7, haze: DUSTY, curtains: 0.9, film: { ...FILMS.amber, contrast: 0.2 } },

  teahouse: { rock: BARE_ROCK, gravel: 0, dust: 0.5, haze: THIN, curtains: 0.4, film: FILMS.teal },
  shore: { rock: { light: '#5f706e', dark: '#161f1f', gloss: 0.7 }, gravel: 0.6, dust: 0.8, haze: MISTY, curtains: 0.8, film: FILMS.teal },
  quarry: { rock: { light: '#6e8480', dark: '#1a2624', gloss: 0.25 }, gravel: 0.8, dust: 0.8, haze: MISTY, curtains: 0.8, film: FILMS.teal },
  tinderbox: { rock: { light: '#6e8480', dark: '#1a2624', gloss: 0.25 }, gravel: 0.25, dust: 0.8, haze: VAST, curtains: 0.45, film: FILMS.teal },

  sandbox: { rock: { light: '#b08a72', dark: '#3f2a23', gloss: 0.02 }, gravel: 1, dust: 1, haze: THICK, curtains: 1, film: FILMS.crimson },
  rattlerings: { rock: { light: '#e4c9ba', dark: '#7a5a50', gloss: 0.7 }, gravel: 1, dust: 1, haze: DUSTY, curtains: 0.8, film: FILMS.crimson },

  reef: { rock: { light: '#93a5b6', dark: '#29343f', gloss: 0.5 }, gravel: 0.4, dust: 0.5, haze: THIN, curtains: 0.5, film: FILMS.steel },
  fogbank: { rock: { light: '#d6e2ec', dark: '#66798b', gloss: 0.8 }, gravel: 1, dust: 1, haze: THICK, curtains: 1, film: FILMS.steel },
  driftfield: { rock: { light: '#c9c6bd', dark: '#535049', gloss: 0.05 }, gravel: 0.6, dust: 0.9, haze: MISTY, curtains: 0.7, film: FILMS.steel },

  stage: { rock: { light: '#b8936a', dark: '#402e26', gloss: 0.35 }, gravel: 0.4, dust: 0.6, haze: CLEAR, curtains: 0.15, film: FILMS.dunes },
  pit: { rock: { light: '#d8c4b4', dark: '#55443e', gloss: 0.55 }, gravel: 1, dust: 1, haze: MISTY, curtains: 0.6, film: FILMS.dunes },
  crescendo: { rock: { light: '#b8936a', dark: '#402e26', gloss: 0.35 }, gravel: 0.25, dust: 0.7, haze: VAST, curtains: 0.3, film: FILMS.dunes },

  downbeat: { rock: { light: '#6a6c80', dark: '#181a24', gloss: 0.5 }, gravel: 0.6, dust: 0.9, haze: THIN, curtains: 0.4, film: FILMS.night },
  silence: { rock: { light: '#545660', dark: '#131419', gloss: 0.3 }, gravel: 0.4, dust: 0.35, haze: CLEAR, curtains: 0.1, film: FILMS.night },
  offbeat: { rock: { light: '#6a6c80', dark: '#181a24', gloss: 0.5 }, gravel: 0.25, dust: 0.7, haze: VAST, curtains: 0.3, film: FILMS.night },

  graveyard: { rock: { light: '#7a6e84', dark: '#221d2c', gloss: 0.15 }, gravel: 0.55, dust: 0.9, haze: { density: 0.0002, sudden: 1.25, most: 0.86 }, curtains: 0.5, film: FILMS.violet },
}
