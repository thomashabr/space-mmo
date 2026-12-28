import type { Vector3 } from 'three'
import type { Faction, FlagshipKind } from '../../../sim/types.ts'
import type { LargeCoat } from '../../structures/coats.ts'
import type { HullModel } from '../hulls/fittings.ts'
import { buildHunger } from './hunger.ts'
import { buildMeridian } from './meridian.ts'

export interface TitanDesign {
  build: () => HullModel
  maker: Faction
  coat: LargeCoat
  /** How many pieces it breaks into, and which of them a point of the model belongs to. */
  pieces: number
  pieceAt: (point: Vector3) => number
}

/** Both are built at a fifth of their size, see their models. */
export const TITAN_SCALE = 5

export const TITANS: Record<FlagshipKind, TitanDesign> = {
  meridian: {
    build: buildMeridian,
    maker: 'vela',
    coat: { colors: ['#a9b4be', '#7c8893', '#cfd9e0', '#2a3139'], finish: { roughness: 0.85, shine: 1.6, wear: 0.4, lamps: 3 } },
    pieces: 4,
    pieceAt: ({ z }) => (z < -52 ? 0 : z < 14 ? 1 : z < 70 ? 2 : 3),
  },
  hunger: {
    build: buildHunger,
    maker: 'mara',
    coat: { colors: ['#565a5e', '#6b4a38', '#b98a2c', '#26282b'], finish: { metalness: 0.45, roughness: 0.9, shine: 1.3, wear: 0.9, bare: '#a8a49c' } },
    // The jaws part from each other and from the engines
    pieces: 4,
    pieceAt: ({ y, z }) => (z > 50 ? 3 : z > -8 ? 2 : y > -9 ? 0 : 1),
  },
}
