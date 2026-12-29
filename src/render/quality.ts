import type { CityQuality } from './structures/city/index.ts'

export interface Quality {
  /** Upper bound for rendered pixels. Sharp phone displays would otherwise cost more than a desktop. */
  maxPixels: number
  maxPixelRatio: number
  /** Bloom and color grading. Phones render straight to the screen instead. */
  postprocessing: boolean
  samples: number
  shadowSize: number
  /** Tiles with the armor, machinery and windows of ships and stations. */
  hullSize: number
  /** Width of each color of a coat. */
  coatSize: number
  /** Tile with stone for the rocks. */
  stoneSize: number

  skySize: number
  /** Draws threads in the clouds that are finer than their painting. */
  fineClouds: boolean
  stars: number
  /** Curtains of dust between the ship and the horizon. */
  curtains: number
  beltPoints: number
  /** Width of the detailed map of the closest planet. */
  planetSize: number
  /** How finely the crust of a broken planet is cut. */
  shellRows: number

  /** From this many meters on, flagships are rounded off to a grid of that size, also in meters. */
  titanSights: readonly { from: number; cell: number }[]
  /** How far rocks are drawn, in meters. */
  fieldReach: number
  /** How far everything else that floats around is drawn. */
  flotsamReach: number
  /** Detail of rocks from mountains right in front of the ship down to distant dots. */
  rockDetails: readonly [number, number, number, number, number]
  gravel: number
  dust: number
  city: CityQuality
}

const HIGH: Quality = {
  maxPixels: 3_400_000,
  maxPixelRatio: 2,
  postprocessing: true,
  samples: 4,
  shadowSize: 2048,
  hullSize: 2048,
  coatSize: 512,
  stoneSize: 1024,
  skySize: 1024,
  fineClouds: true,
  stars: 26000,
  curtains: 46,
  beltPoints: 9000,
  planetSize: 4096,
  shellRows: 56,
  titanSights: [
    { from: 0, cell: 0 },
    { from: 1100, cell: 4 },
    { from: 3000, cell: 9 },
  ],
  fieldReach: 11000,
  flotsamReach: 5200,
  rockDetails: [56, 24, 11, 5, 2],
  gravel: 900,
  dust: 700,
  city: { density: 1, segments: 180 },
}

const TABLET: Quality = {
  ...HIGH,
  maxPixels: 2_200_000,
  samples: 2,
  shadowSize: 1024,
  hullSize: 1024,
  skySize: 512,
  fineClouds: false,
  stars: 15000,
  curtains: 30,
  beltPoints: 6000,
  planetSize: 2048,
  shellRows: 42,
  titanSights: [
    { from: 0, cell: 1.5 },
    { from: 900, cell: 5 },
    { from: 2600, cell: 11 },
  ],
  fieldReach: 8000,
  flotsamReach: 4200,
  rockDetails: [40, 18, 9, 4, 1],
  gravel: 600,
  dust: 450,
  city: { density: 0.7, segments: 128 },
}

const PHONE: Quality = {
  ...TABLET,
  maxPixels: 1_300_000,
  postprocessing: false,
  samples: 0,
  shadowSize: 0,
  hullSize: 512,
  coatSize: 256,
  stoneSize: 512,
  stars: 9000,
  curtains: 14,
  beltPoints: 4000,
  shellRows: 32,
  titanSights: [
    { from: 0, cell: 4 },
    { from: 700, cell: 9 },
    { from: 2000, cell: 18 },
  ],
  fieldReach: 6000,
  flotsamReach: 3200,
  rockDetails: [28, 14, 7, 3, 1],
  gravel: 380,
  dust: 300,
  city: { density: 0.45, segments: 84 },
}

export function detectQuality(): Quality {
  const forced = new URLSearchParams(location.search).get('quality')
  if (forced === 'high') return HIGH
  if (forced === 'tablet') return TABLET
  if (forced === 'phone') return PHONE
  if (!matchMedia('(pointer: coarse)').matches) return HIGH
  return Math.min(screen.width, screen.height) < 600 ? PHONE : TABLET
}
