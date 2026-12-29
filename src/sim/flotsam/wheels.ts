// Wheels of a clock as large as a city. All of them fit into each other, so whoever draws
// them has to stick to these measures.

/** How many teeth a wheel can have. */
export const TEETH = [12, 18, 24, 36] as const
/** Meters by which one more tooth widens a wheel. */
const MODULE = 2.6
/** How far teeth reach beyond the circle on which two wheels meet, and how deep the gaps between them are. */
export const ADDENDUM = MODULE * 0.9
export const DEDENDUM = MODULE * 1.1

/** Meters from the axis to where the teeth of two wheels meet. */
export const pitchOf = (teeth: number): number => (teeth * MODULE) / 2
/** Meters from the axis to the tip of a tooth. */
export const girthOfWheel = (teeth: number): number => pitchOf(teeth) + ADDENDUM

/** How many teeth a wheel of some size has. */
export const teethOf = (size: number): number => TEETH.reduce((best, teeth) => (Math.abs(girthOfWheel(teeth) - size) < Math.abs(girthOfWheel(best) - size) ? teeth : best), TEETH[0] as number)
