import { Color, type Material } from 'three'
import type { CoatId, HullId } from '../../sim/types.ts'
import { type Artwork, type CoatColors, createCoat, loadArtwork, solidCoat } from './finish/coat.ts'
import type { Finishes } from './finish/finishes.ts'
import type { HullFinish } from './finish/hull-paint.ts'

interface CoatLook {
  /** Main color, second color, accent and dark parts. */
  colors: CoatColors
  /** How the paint takes the light. */
  finish: Partial<HullFinish>
}

/** The coat every ship leaves the shipyard with. */
export const FACTORY_COATS: Record<HullId, CoatLook> = {
  ironclad: { colors: ['#8b97a6', '#4a5663', '#e2702c', '#20262d'], finish: {} },
  saturn: { colors: ['#c9c4b8', '#878f97', '#9a7b4a', '#2f353c'], finish: { roughness: 0.85, shine: 1.2, contrast: 0.7 } },
  obelisk: { colors: ['#8a7760', '#4e463c', '#a88650', '#211f22'], finish: { metalness: 0.55, roughness: 0.8, shine: 1.9, wear: 0.5, bare: '#c8b088' } },
  kraken: { colors: ['#6a6684', '#474b66', '#2fc4b8', '#1b1d2a'], finish: { metalness: 0.5, roughness: 0.62, shine: 2.1, wear: 0.45, bare: '#a8dcd6' } },
}

type ArtworkId = Exclude<CoatId, 'vela'>

/** The patterns are drawings in public/livery. These are their main colors, for wreckage and in case a file is missing. */
const COATS: Record<ArtworkId, CoatLook> = {
  mara: { colors: ['#ffc400', '#232427', '#ffc400', '#1c1d20'], finish: { roughness: 1.1, wear: 0.95, bare: '#8f9092' } },
  kingfisher: { colors: ['#0a6f86', '#19b7c4', '#ff7a1f', '#06303c'], finish: { roughness: 0.5, metalness: 0.35, shine: 1.6, wear: 0.4 } },
  midnight: { colors: ['#17191f', '#0f1115', '#aeb9cc', '#0a0b0e'], finish: { roughness: 1.5, shine: 0.6, relief: 0.6, contrast: 0.7, wear: 0.4, bare: '#5b6068' } },
  blueonion: { colors: ['#f4f6f8', '#e8edf4', '#1d3f9e', '#14296a'], finish: { roughness: 0.3, metalness: 0, shine: 1.4, relief: 0.5, contrast: 0.3, wear: 0.06, bare: '#ffffff', grime: 0.45 } },
  gold: { colors: ['#f0b83e', '#ffd978', '#c98a1c', '#6b4710'], finish: { roughness: 0.7, metalness: 1, shine: 1.9, contrast: 0.7, wear: 0.3, bare: '#fff1c9', grime: 0.7 } },
  firebird: { colors: ['#5a0d10', '#c22a12', '#ff9a3c', '#1d0608'], finish: { roughness: 0.62, metalness: 0.4, shine: 1.5, wear: 0.36, bare: '#ffb36b', embers: 1.6 } },
}
const ARTWORK_IDS = Object.keys(COATS) as ArtworkId[]

export interface Paint {
  armor: Material
  decks: Material
  /** For the pieces that remain after an explosion. */
  colors: Color[]
}

const loadDrawing = async (id: ArtworkId) => [id, await loadArtwork(`${import.meta.env.BASE_URL}livery/${id}.svg`)] as const

/** Mixes each paint once, when the first ship wants it. The artwork is there from the start, so nobody waits for a download. */
export class PaintShop {
  private readonly finishes: Finishes
  private readonly artwork: ReadonlyMap<ArtworkId, Artwork | null>
  private readonly size: number
  private readonly mixed = new Map<string, Paint>()

  /** `size` is the width of one square of the artwork in pixels. */
  static async open(finishes: Finishes, size: number): Promise<PaintShop> {
    return new PaintShop(finishes, new Map(await Promise.all(ARTWORK_IDS.map(loadDrawing))), size)
  }

  private constructor(finishes: Finishes, artwork: ReadonlyMap<ArtworkId, Artwork | null>, size: number) {
    this.finishes = finishes
    this.artwork = artwork
    this.size = size
  }

  mix(id: CoatId, hull: HullId): Paint {
    const key = id === 'vela' ? hull : id
    let paint = this.mixed.get(key)
    if (!paint) {
      const { colors, finish } = id === 'vela' ? FACTORY_COATS[hull] : COATS[id]
      const artwork = id === 'vela' ? null : this.artwork.get(id)
      const coat = artwork ? createCoat(artwork, this.size) : solidCoat(colors)
      paint = {
        armor: this.finishes.paint(coat, finish),
        decks: this.finishes.decks(coat, finish),
        colors: colors.map((color) => new Color(color)),
      }
      this.mixed.set(key, paint)
    }
    return paint
  }
}
