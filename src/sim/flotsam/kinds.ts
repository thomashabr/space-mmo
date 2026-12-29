import type { FlotsamKind } from '../types.ts'

// What floats between the rocks. Some of it was lost, some of it is alive and some of it
// nobody can explain.

export interface FlotsamSpec {
  /** Least and greatest distance from its middle to its farthest point, in meters. */
  size: readonly [number, number]
  /** Radius of the ball that others run into, as a share of that. */
  core: number
  /** Damage it takes to break it, times the square of its size. */
  toughness: number
  /** Least and greatest speed at which it turns around itself, in radians per second. */
  tumble: readonly [number, number]
  /** Floats the right way up. */
  upright?: boolean
  /** Shots hit it, but ships fly right through. */
  soft?: boolean
  /** How it gets around: meters to the sides and up, and seconds for one round. */
  roam?: { across: number; up: number; seconds: number }
}

export const FLOTSAM: Record<FlotsamKind, FlotsamSpec> = {
  crate: { size: [8.5, 11.5], core: 0.82, toughness: 0.38, tumble: [0.05, 0.4] },
  satellite: { size: [14, 22], core: 0.42, toughness: 0.16, tumble: [0.02, 0.09] },
  fuel: { size: [11, 16], core: 0.64, toughness: 0.22, tumble: [0.04, 0.22] },
  pod: { size: [6, 8.5], core: 0.86, toughness: 0.9, tumble: [0.1, 0.5] },
  hulk: { size: [28, 74], core: 0.6, toughness: 0.09, tumble: [0.01, 0.05] },

  jelly: { size: [9, 58], core: 0.6, toughness: 0.1, tumble: [0, 0], upright: true, soft: true, roam: { across: 14, up: 20, seconds: 46 } },
  manta: { size: [24, 46], core: 0.42, toughness: 0.2, tumble: [0, 0], soft: true, roam: { across: 260, up: 46, seconds: 74 } },
  comet: { size: [16, 30], core: 0.88, toughness: 0.4, tumble: [0.06, 0.2] },
  snowflake: { size: [9, 30], core: 0.55, toughness: 0.06, tumble: [0.05, 0.3] },

  lantern: { size: [6, 9.5], core: 0.8, toughness: 0.3, tumble: [0, 0], upright: true, roam: { across: 5, up: 7, seconds: 31 } },
  gear: { size: [16, 48], core: 0.7, toughness: 0.2, tumble: [0.05, 0.2] },
  feather: { size: [20, 52], core: 0.3, toughness: 0.04, tumble: [0.02, 0.1], soft: true, roam: { across: 26, up: 34, seconds: 58 } },
  bell: { size: [9, 22], core: 0.78, toughness: 0.5, tumble: [0, 0], upright: true },
  dandelion: { size: [10, 21], core: 0.62, toughness: 0.05, tumble: [0, 0], upright: true, roam: { across: 34, up: 18, seconds: 66 } },
  bottle: { size: [15, 22], core: 0.5, toughness: 0.14, tumble: [0.04, 0.16] },
  teacup: { size: [13, 21], core: 0.74, toughness: 0.12, tumble: [0.05, 0.25] },
  plate: { size: [16, 30], core: 0.5, toughness: 0.07, tumble: [0.05, 0.3] },
  teapot: { size: [26, 40], core: 0.68, toughness: 0.14, tumble: [0.02, 0.09] },
  spoon: { size: [26, 44], core: 0.32, toughness: 0.3, tumble: [0.03, 0.14] },
}
