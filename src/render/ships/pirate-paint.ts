import { Color } from 'three'
import type { Pot } from './kit/cladding.ts'
import { SWATCH } from './kit/plating.ts'

/** Everything the pirates own is painted from the same four pots. The colors themselves are in structures/coats.ts. */
export const PIRATE_PAINT = {
  bone: { swatch: SWATCH.main, color: new Color(2.3, 2.15, 1.9) },
  rust: { swatch: SWATCH.accent },
  slate: { swatch: SWATCH.main },
  charcoal: { swatch: SWATCH.second },
} satisfies Record<string, Pot>
