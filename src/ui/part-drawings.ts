import type { Color } from 'three'
import { GUN_LOOKS } from '../render/effects/gun-looks.ts'
import { ENGINE_MODELS } from '../render/ships/engines/index.ts'
import { LIGHT } from '../render/palette.ts'
import { FACTORY_COATS } from '../render/ships/paint-shop.ts'
import { slotOf } from '../sim/parts.ts'
import type { CoatId, EngineId, GunId, HullId, PartId } from '../sim/types.ts'
import { arc, disc, html, path, ticks } from '../hud/svg.ts'

// What a pilot sees when looking straight into the part: the bow of a ship, the muzzle
// of a gun, the nozzle of an engine, a piece of the painted armor. Drawn around zero,
// within a radius of 30 units. Every light has the color it has in space.

interface Mouth {
  lines: string
  /** Heavier parts, for example a thick barrel. */
  bold?: string
  light: string
}

const circle = (radius: number): string => arc(radius, 0, 360)
const evenly = (count: number, first = 0): number[] => Array.from({ length: count }, (_, i) => first + (360 / count) * i)

/** The same disc several times on a circle around zero. */
const crown = (angles: number[], distance: number, radius: number): string =>
  angles.map((angle) => disc(Math.cos((angle * Math.PI) / 180) * distance, Math.sin((angle * Math.PI) / 180) * distance, radius)).join('')

/** The same shape turned to several angles. Its points are drawn as if it pointed up. */
const wheel = (angles: number[], points: readonly (readonly [number, number])[]): string =>
  angles
    .map((angle) => {
      const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
      return `M${points.map(([x, y]) => `${(x * cos - y * sin).toFixed(1)} ${(x * sin + y * cos).toFixed(1)}`).join('L')}Z`
    })
    .join('')

const SIX = evenly(6, -90)
const THREE = evenly(3, -90)

/** Both halves of something symmetrical, given the points of the right one from top to bottom. */
const twins = (points: readonly (readonly [number, number])[]): string => {
  const left = points.map(([x, y]) => [-x, y] as const).toReversed()
  return `M${[...points, ...left].map(([x, y]) => `${x} ${y}`).join('L')}Z`
}

const MOUTHS: Record<HullId | GunId | EngineId, Mouth> = {
  ironclad: {
    lines: `${twins([[5, -14], [10, -9], [25, -5], [27, 1], [22, 7], [10, 10], [6, 15]])}M-25 -5L-10 1V10M25 -5L10 1V10`,
    bold: 'M-4 -14V-25H4V-14M-10 -20H10M-17 -7V-13M17 -7V-13M0 15V21',
    light: disc(0, 1, 4.6),
  },
  saturn: { lines: circle(29) + circle(6) + 'M-22 0H-6M22 0H6M0 -22V-6M0 22V6', bold: arc(25, -78, 78) + arc(25, 102, 258), light: disc(0, 0, 3.4) + wheel([45, 135, 225, 315], [[-1.6, -23], [1.6, -23], [1.6, -19], [-1.6, -19]]) },
  obelisk: {
    lines: `${twins([[2, -26], [6, -31], [7, -12], [9, 4], [6, 20], [0, 31]])}M-9 4H9M-7 -12H7`,
    bold: 'M-9 -4H-17M9 -4H17M-9 7H-17M9 7H17M0 -22V-14',
    light: 'M-1.7 -8H1.7V0H-1.7ZM-1.7 9H1.7V17H-1.7Z',
  },
  kraken: {
    lines: circle(12) + evenly(5, -90).map((angle) => arc(19, angle - 22, angle + 22)).join(''),
    bold: wheel(evenly(5), [[-3.4, -12], [-5, -22], [0, -30], [5, -22], [3.4, -12]]),
    light: disc(0, 0, 7),
  },
  hail: { lines: circle(22) + ticks(13, 22, evenly(4, 45)), bold: circle(12), light: disc(0, 0, 5.5) },
  cloudburst: { lines: circle(26) + crown(SIX, 15, 6.6) + circle(4), light: crown(SIX, 15, 3) },
  thunder: { lines: circle(19), bold: [0, 120, 240].map((angle) => arc(27, angle - 132, angle - 48)).join(''), light: disc(0, 0, 12) },
  lightning: {
    lines: `${arc(28, 145, 215)}${arc(28, -35, 35)}M-28 -9H-18M-28 9H-18M28 -9H18M28 9H18`,
    bold: 'M-16 -25H-8V25H-16ZM16 -25H8V25H16Z',
    light: 'M0 -27L3 0L0 27L-3 0Z',
  },
  balllightning: {
    lines: circle(28) + arc(16, -60, 0) + arc(16, 60, 120) + arc(16, 180, 240),
    bold: [90, 210, 330].map((angle) => arc(28, angle - 13, angle + 13)).join(''),
    light: disc(0, 0, 9) + wheel(evenly(3), [[-2.4, -8], [3.6, -15], [0.4, -15.6], [2, -26], [-4.4, -14], [-0.8, -13.4]]),
  },
  tradewind: { lines: circle(27) + circle(18) + ticks(18, 27, evenly(14)), light: disc(0, 0, 12) },
  whirlwind: {
    lines: 'M-15 -15H15V15H-15ZM-16 -19L-11 -28H11L16 -19ZM-16 19L-11 28H11L16 19ZM-19 -16L-28 -11V11L-19 16ZM19 -16L28 -11V11L19 16Z',
    light: 'M-9 -9H9V9H-9Z',
  },
  monsoon: { lines: circle(29) + crown(THREE, 14, 10.5), light: crown(THREE, 14, 6) },
  mistral: { lines: circle(28) + circle(20) + ticks(20, 28, evenly(20)) + circle(4), light: `${disc(0, 0, 16)}${disc(0, 0, 8)}` },
  solarwind: {
    lines: circle(18) + wheel(evenly(12), [[-3.6, -20], [0, -30], [3.6, -20]]),
    bold: circle(6),
    light: `${disc(0, 0, 15)}${disc(0, 0, 9)}`,
  },
}

/** Shipyards have colors of their own, so the factory coat shows all of them. The others show their artwork, all four squares at once. */
function drawSwatch(coat: CoatId): HTMLElement {
  const swatch = html('i', 'dial__swatch')
  const shipyards = Object.values(FACTORY_COATS).map(({ colors: [main] }, i) => `${main} ${i * 25}% ${(i + 1) * 25}%`)
  swatch.style.backgroundImage = coat === 'vela' ? `conic-gradient(${shipyards.join(', ')})` : `url(${import.meta.env.BASE_URL}livery/${coat}.svg)`
  return swatch
}

export interface PartDrawing {
  shapes: SVGElement[]
  swatch: HTMLElement | null
  /** Color of the light inside, for CSS. */
  light: string
}

const isCoat = (part: PartId): part is CoatId => slotOf(part) === 'coat'
const isGun = (part: PartId): part is GunId => part in GUN_LOOKS
const isEngine = (part: PartId): part is EngineId => part in ENGINE_MODELS

/** Lamps of ships are ours, and ours are cool. */
const lightOf = (part: PartId): Color => (isGun(part) ? GUN_LOOKS[part].color : isEngine(part) ? ENGINE_MODELS[part].flame.color : LIGHT.friend)

export function drawPart(part: PartId): PartDrawing {
  if (isCoat(part)) return { shapes: [], swatch: drawSwatch(part), light: 'none' }
  const { lines, bold = '', light } = MOUTHS[part]
  return { shapes: [path('dial__light', light), path('dial__lines', lines), path('dial__bold', bold)], swatch: null, light: lightOf(part).getStyle() }
}
