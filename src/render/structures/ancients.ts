import type { PlateStyle } from '../ships/kit/plate.ts'
import { HEAVY } from './structure.ts'

// Nobody knows who built the gates. Whatever they left behind looks neither like
// Vela ships nor like pirates: pale stone on dark metal, with light in its seams.

export const STONE = '#cfc8b8'
export const DARK_STONE = '#4b5157'
/** The same two after they went through the fire. */
export const CHARRED_STONE = '#6a5b50'
export const SOOTY_STONE = '#33302f'

export const SLAB: Partial<PlateStyle> = { ...HEAVY, lift: 1.4, depth: 4, gap: 0.5, bevel: 0.7, cut: 3, worn: 1.6, step: 9 }
