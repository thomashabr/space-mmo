import type { FlotsamKind } from '../../sim/types.ts'

/** How something goes to pieces. Sizes are measured by the size of the thing itself. */
export interface BreakLook {
  /** Brightness of the first moment. */
  flash: number
  /** Brightness of a ring that runs away from it. */
  ring: number
  /** Sparks or splinters, how fast they fly and for how many seconds they are seen. */
  splinters: number
  pace: number
  seconds: number
  /** Clouds that stay behind for a moment. */
  puffs: number
  /** Whether splinters glow like hot metal instead of wearing the color of the thing. */
  hot: boolean
}

const METAL: BreakLook = { flash: 1.4, ring: 0.06, splinters: 26, pace: 7, seconds: 0.9, puffs: 2, hot: true }
const PORCELAIN: BreakLook = { flash: 0.7, ring: 0, splinters: 46, pace: 4.5, seconds: 1.5, puffs: 3, hot: false }
const ICE: BreakLook = { flash: 0.9, ring: 0.12, splinters: 40, pace: 5, seconds: 1.3, puffs: 4, hot: false }
/** Nobody who is alive burns. They let go of all their light at once. */
const LIFE: BreakLook = { flash: 1.2, ring: 0.5, splinters: 54, pace: 2.2, seconds: 2.4, puffs: 3, hot: false }
const AIR: BreakLook = { flash: 0.25, ring: 0, splinters: 24, pace: 1.6, seconds: 2.6, puffs: 3, hot: false }

export const BREAK_LOOKS: Record<FlotsamKind, BreakLook> = {
  crate: METAL,
  satellite: METAL,
  // The explosion takes care of the rest.
  fuel: { ...METAL, flash: 0, puffs: 0 },
  pod: METAL,
  hulk: { ...METAL, splinters: 60, pace: 3.4, seconds: 1.6, puffs: 5 },
  jelly: LIFE,
  manta: LIFE,
  comet: { ...ICE, splinters: 60, puffs: 7 },
  snowflake: ICE,
  lantern: { ...AIR, flash: 0.9, pace: 3 },
  gear: METAL,
  feather: AIR,
  bell: { ...METAL, ring: 0.5 },
  dandelion: AIR,
  bottle: PORCELAIN,
  teacup: PORCELAIN,
  plate: PORCELAIN,
  teapot: PORCELAIN,
  spoon: METAL,
}
