import { path, svg } from './svg.ts'

const BLADES = 'M-8 -9L7 6M8 -9L-7 6M-9.5 2.5L-3.5 8.5M9.5 2.5L3.5 8.5'

/** Two crossed blades: the fleets are fighting here. On the HUD and on both maps. */
export const battleSign = (className: string): SVGSVGElement =>
  svg('svg', { viewBox: '-14 -14 28 28', class: `battle-sign ${className}`, 'aria-hidden': 'true' }, path('battle-sign__plate', BLADES), path('battle-sign__blades', BLADES))
