import type { SystemId } from '../../../sim/types.ts'
import { type LargeCoat, PIRATE_COAT } from '../../structures/coats.ts'

// Colors of everybody who does not visit the paint shop of the hangar: main color, second
// color, signal color and the dark one in between.

/** Cream and cobalt. A patrol wants to be seen. */
export const PATROL: LargeCoat = { colors: ['#d8d2c4', '#8d9296', '#2447ff', '#262b31'], finish: { roughness: 0.8, shine: 1.3, wear: 0.4 } }

const FREIGHT: LargeCoat['finish'] = { wear: 0.8 }
/** Every owner paints the tug, and the containers come from everywhere. */
export const FREIGHTERS: LargeCoat[] = [
  { colors: ['#cbb68d', '#1d5561', '#b4452c', '#2a2622'], finish: FREIGHT },
  { colors: ['#1f8c82', '#d9d0bd', '#e0a83a', '#1d2a2c'], finish: FREIGHT },
  { colors: ['#5e87ab', '#cfc8ba', '#c0522e', '#1f2833'], finish: FREIGHT },
  { colors: ['#c8973a', '#4a4652', '#e6dfd0', '#25211f'], finish: FREIGHT },
]

const GLOSS: LargeCoat['finish'] = { roughness: 0.6, shine: 1.6, wear: 0.3 }
/** Black flames on a white shell, and one color that glitters. */
export const COLLECTORS: LargeCoat[] = [
  { colors: ['#e4dfd4', '#2c333c', '#2f7fe0', '#1a1e24'], finish: GLOSS },
  { colors: ['#e4dfd4', '#243b3a', '#1fa08e', '#161f1f'], finish: GLOSS },
  { colors: ['#e2dbe0', '#3a3148', '#8b6fe0', '#1d1926'], finish: GLOSS },
]

/** Moonlight on polished steel. */
export const VELA: LargeCoat = { colors: ['#9fb0bf', '#6f8292', '#dce7ee', '#27303a'], finish: { roughness: 0.8, shine: 1.7, wear: 0.35, lamps: 3 } }
/** Iron out of a foundry that never stops. */
export const MARA: LargeCoat = { colors: ['#6e4a40', '#3a2a26', '#e0a040', '#140f10'], finish: { metalness: 0.4, roughness: 0.9, shine: 1.2, wear: 0.9 } }

const clan = (colors: LargeCoat['colors'], finish: LargeCoat['finish'] = {}): LargeCoat => ({ colors, finish: { ...PIRATE_COAT.finish, ...finish } })

/** The pirates of every system can be told apart from afar. */
export const CLAN_COATS: Record<SystemId, LargeCoat> = {
  jewelbox: PIRATE_COAT,
  campfire: clan(['#8c8474', '#5a5348', '#d8b25a', '#1d1a16'], { roughness: 1.05 }),
  nursery: clan(['#c25a2c', '#5b4a40', '#e8d8b0', '#1f1815'], { wear: 0.8 }),
  lighthouse: clan(['#5d6c72', '#39454a', '#d6d2c4', '#14191c'], { metalness: 0.7 }),
  duet: clan(['#6b2f42', '#3a2129', '#d9b38a', '#160e12'], { roughness: 0.7 }),
  metronome: clan(['#3f4350', '#262932', '#c9ccd6', '#0e1014'], { metalness: 0.75, roughness: 0.7 }),
  maw: clan(['#2a2630', '#1a181f', '#8a6fb0', '#0b0a0e'], { roughness: 0.8, lamps: 2.4 }),
  birdcage: clan(['#8a7a2c', '#4a4424', '#1c1a14', '#14120c'], { wear: 0.8 }),
  aquarium: clan(['#2f7f86', '#24454c', '#f0906a', '#0e191c'], { roughness: 0.7 }),
  chinashop: clan(['#a8332c', '#54261f', '#e9e2d2', '#1b100e'], { wear: 1, roughness: 0.85 }),
}
