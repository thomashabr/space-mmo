import type { CoatColors } from '../ships/finish/coat.ts'
import type { HullFinish } from '../ships/finish/hull-paint.ts'

// Colors of everything too large to visit a paint shop.

export interface LargeCoat {
  colors: CoatColors
  finish: Partial<HullFinish>
}

/** Sun-bleached walls with orange signs. */
export const STATION_COAT: LargeCoat = { colors: ['#b9ac98', '#7c7264', '#c8642c', '#332e2a'], finish: { roughness: 1.05, wear: 1, grime: 1, lamps: 3 } }

/** Stone that has been waiting in the cold for two hundred years. */
export const GATE_COAT: LargeCoat = { colors: ['#8d877c', '#50545a', '#7d8f98', '#22262b'], finish: { metalness: 0.4, roughness: 1, shine: 1.1, wear: 0.8, bare: '#c9c2b4' } }
/** The same stone after a fire that never went out. */
export const BURNT_GATE_COAT: LargeCoat = { colors: ['#6a5a52', '#3c3438', '#9a6a3a', '#1a171c'], finish: { metalness: 0.55, roughness: 0.95, shine: 1.2, wear: 0.9, bare: '#b89a70', lamps: 1.6 } }
/** Cold white light in the first one, embers in the second. */
export const GATE_LIGHTS = { cold: '#8fd0ff', ember: '#ff6a2c' } as const

/** Rust and soot. Whatever the pirates did not steal last week is painted over. */
export const PIRATE_COAT: LargeCoat = { colors: ['#6a5650', '#4a3a36', '#c8401e', '#1c1614'], finish: { metalness: 0.5, roughness: 0.95, shine: 1.35, wear: 1, bare: '#a89684', lamps: 1.8 } }
/** Two hundred years without a new coat. */
export const WRECK_COAT: LargeCoat = { colors: ['#a59a88', '#8b8272', '#46618c', '#3b352f'], finish: { metalness: 0.25, roughness: 1.15, shine: 0.9, wear: 1, grime: 1.1, lamps: 0 } }
