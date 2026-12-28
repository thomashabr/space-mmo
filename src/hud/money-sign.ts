import { path, svg } from './svg.ts'

/** The currency are carats, so a cut diamond seen from the side stands for them everywhere. */
const OUTLINE = 'M-6 -8H6L11 -2L0 10L-11 -2Z'
const FACETS = 'M-11 -2H11M-6 -8L-4 -2L0 10L4 -2L6 -8'

export const moneySign = (className = ''): SVGSVGElement =>
  svg('svg', { viewBox: '-13 -11 26 24', class: `money-sign ${className}`.trim(), 'aria-hidden': 'true' }, path('money-sign__cut', OUTLINE + FACETS))
