import { svg } from '../hud/svg.ts'
import type { Faction } from '../sim/types.ts'

/** Vela sails under a sail full of wind, Mara under a row of teeth. */
const MARKS: Record<Faction, string> = {
  vela: 'M0 15C5 5 13 0 20 0s15 5 20 15C34 9 27 6.5 20 6.5S6 9 0 15Z',
  mara: 'M0 1H40V8.5L35 15.5L30 8.5L25 15.5L20 8.5L15 15.5L10 8.5L5 15.5L0 8.5Z',
}

export const sideMark = (side: Faction): SVGSVGElement =>
  svg('svg', { viewBox: '0 0 40 16', class: 'maker-mark', 'aria-hidden': 'true' }, svg('path', { d: MARKS[side] }))
