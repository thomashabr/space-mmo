import { arc, disc, html, path, svg } from '../hud/svg.ts'
import { slotOf } from '../sim/parts.ts'
import type { PartId } from '../sim/types.ts'
import { drawPart } from './part-drawings.ts'
import { shareOf, TRAITS } from './part-traits.ts'

const RIM = 45
/** Degrees that belong to the first, second and third trait, clockwise from the upper left. */
const SECTORS = [
  { from: -143, to: -37 },
  { from: -23, to: 83 },
  { from: 97, to: 203 },
] as const

/** A part as a dial: what one looks into in the middle, what it is good at around the rim. */
export function createDial(part: PartId, rank = 1): HTMLElement {
  const { shapes, swatch, light } = drawPart(part)
  const traits = TRAITS[slotOf(part)]
  const rim = traits.flatMap((trait, i) => {
    const { from, to } = SECTORS[i]
    return [path('dial__track', arc(RIM, from, to)), path('dial__fill', arc(RIM, from, from + (to - from) * shareOf(part, trait, rank)))]
  })
  const dial = html(
    'span',
    'dial',
    svg(
      'svg',
      { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' },
      path('dial__plate', disc(0, 0, 38)),
      ...(rim.length > 0 ? rim : [path('dial__track', arc(RIM, 0, 360))]),
      ...shapes,
    ),
    ...(swatch ? [swatch] : []),
  )
  dial.style.setProperty('--light', light)
  return dial
}

/** Tells which part of the rim a word belongs to. */
export const sectorSign = (index: number): SVGSVGElement =>
  svg(
    'svg',
    { viewBox: '-50 -50 100 100', class: 'sector-sign', 'aria-hidden': 'true' },
    ...SECTORS.map(({ from, to }, i) => path(i === index ? 'dial__fill' : 'dial__track', arc(40, from, to))),
  )
