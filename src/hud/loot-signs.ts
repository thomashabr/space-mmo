import { GOODS_NAMES } from '../content/hub.ts'
import { LOOT_COLORS, MATERIAL_COLORS } from '../content/looks.ts'
import type { Item, Material, Salvage } from '../sim/types.ts'
import { html, path, svg } from './svg.ts'

// Line drawings of the pieces that float around in space, drawn around zero within a
// radius of ten units. Whoever has picked one up knows it again.

export type Goods = Item | Salvage | Material

const COLORS: Record<Goods, string> = { ...LOOT_COLORS, ...MATERIAL_COLORS }

const ROCK = 'M-8 -1L-4 -8L4 -8L8 -2L6 6L-2 9L-8 5ZM-4 -8L0 0L8 -2M0 0L-2 9M0 0L-8 -1'
const GEM = 'M0 -10L6 0L0 10L-6 0ZM-6 0H6'

const SIGNS: Record<Goods, string> = {
  iron: ROCK,
  ice: ROCK,
  glass: ROCK,
  crystal: ROCK,
  nectar: 'M0 -10C4 -4 7 -1 7 3A7 7 0 0 1 -7 3C-7 -1 -4 -4 0 -10ZM-3 3A3 3 0 0 0 0 6',
  pearl: 'M9 0A9 9 0 1 1 -9 0A9 9 0 1 1 9 0ZM-5 -1A5 5 0 0 1 -1 -5',
  cobalt: 'M0 -9L8 -4.5V4.5L0 9L-8 4.5V-4.5ZM-8 -4.5L0 0L8 -4.5M0 0V9',
  core: GEM,
  spark: GEM,
  scrap: 'M-10 2L-3 -6L4 -4L10 -9M-10 2L-4 7L3 5L4 -4M3 5L9 0L10 -9',
  coil: 'M-10 0H-7M7 0H10M-7 0C-7 -10 -2 -10 -2 0S-5 8 -4 1S2 -10 3 0S0 8 1 1S7 -9 7 0',
  plating: 'M-9 -5L3 -9L9 -5L-3 -1ZM-9 0L-3 4L9 0M-9 5L-3 9L9 5',
  optics: 'M0 -10A14 14 0 0 1 0 10A14 14 0 0 1 0 -10ZM-10 0H-5M5 0H10',
  coolant: 'M0 -10V10M-8.7 -5L8.7 5M-8.7 5L8.7 -5M-3 -8L0 -5L3 -8M-3 8L0 5L3 8',
  seed: 'M0 -10L2 -2.6L9 -4.6L3.6 0L9 4.6L2 2.6L0 10L-2 2.6L-9 4.6L-3.6 0L-9 -4.6L-2 -2.6Z',
}

export function goodsSign(item: Goods): SVGSVGElement {
  const sign = svg('svg', { viewBox: '-11 -11 22 22', class: 'goods-sign', 'aria-hidden': 'true' }, path('goods-sign__lines', SIGNS[item]))
  sign.style.setProperty('--goods', COLORS[item])
  return sign
}

/** A sign with a number, for example how much of it there is. Names it for those who cannot see the sign. */
export function goodsCount(item: Goods, words: string, className = ''): HTMLElement {
  const count = html('span', `goods ${className}`.trim(), goodsSign(item), words)
  count.setAttribute('aria-label', `${GOODS_NAMES[item]}: ${words}`)
  return count
}
