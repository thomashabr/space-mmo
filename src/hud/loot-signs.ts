import { ITEM_NAMES } from '../content/story.ts'
import { LOOT_COLORS } from '../content/looks.ts'
import type { Item, Salvage } from '../sim/types.ts'
import { html, path, svg } from './svg.ts'

// Line drawings of the pieces that float around in space, drawn around zero within a
// radius of ten units. Whoever has picked one up knows it again.

export type Goods = Item | Salvage

const ROCK = 'M-8 -1L-4 -8L4 -8L8 -2L6 6L-2 9L-8 5ZM-4 -8L0 0L8 -2M0 0L-2 9M0 0L-8 -1'
const GEM = 'M0 -10L6 0L0 10L-6 0ZM-6 0H6'

const SIGNS: Record<Goods, string> = {
  iron: ROCK,
  ice: ROCK,
  glass: ROCK,
  crystal: ROCK,
  core: GEM,
  spark: GEM,
  scrap: 'M-10 2L-3 -6L4 -4L10 -9M-10 2L-4 7L3 5L4 -4M3 5L9 0L10 -9',
  coil: 'M-10 0H-7M7 0H10M-7 0C-7 -10 -2 -10 -2 0S-5 8 -4 1S2 -10 3 0S0 8 1 1S7 -9 7 0',
  seed: 'M0 -10L2 -2.6L9 -4.6L3.6 0L9 4.6L2 2.6L0 10L-2 2.6L-9 4.6L-3.6 0L-9 -4.6L-2 -2.6Z',
}

function goodsSign(item: Goods): SVGSVGElement {
  const sign = svg('svg', { viewBox: '-11 -11 22 22', class: 'goods-sign', 'aria-hidden': 'true' }, path('goods-sign__lines', SIGNS[item]))
  sign.style.setProperty('--goods', LOOT_COLORS[item])
  return sign
}

/** A sign with a number, for example how much of it there is. Names it for those who cannot see the sign. */
export function goodsCount(item: Goods, words: string, className = ''): HTMLElement {
  const count = html('span', `goods ${className}`.trim(), goodsSign(item), words)
  count.setAttribute('aria-label', `${ITEM_NAMES[item]}: ${words}`)
  return count
}
