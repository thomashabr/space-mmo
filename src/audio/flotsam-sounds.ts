import type { Flotsam, FlotsamKind } from '../sim/types.ts'
import type { Chord, Tone } from './notes.ts'

// What the things between the rocks sound like when somebody shoots at them. Small ones
// sound higher than large ones, and no two of them sound exactly the same.

type Material = 'china' | 'glass' | 'silver' | 'bronze' | 'steel' | 'ice' | 'flesh' | 'down'

const MATERIALS: Record<FlotsamKind, Material> = {
  crate: 'steel',
  satellite: 'steel',
  fuel: 'steel',
  pod: 'steel',
  hulk: 'steel',
  jelly: 'flesh',
  manta: 'flesh',
  comet: 'ice',
  snowflake: 'glass',
  lantern: 'down',
  gear: 'steel',
  feather: 'down',
  bell: 'bronze',
  dandelion: 'down',
  bottle: 'glass',
  teacup: 'china',
  plate: 'china',
  teapot: 'china',
  spoon: 'silver',
}

/** What rings along with the note of a bell: how much higher, how loud and for how many seconds. */
const PARTIALS = [
  [0.5, 0.5, 2.4],
  [1, 1, 1.8],
  [1.2, 0.5, 1.2],
  [2, 0.55, 0.8],
  [2.99, 0.25, 0.4],
] as const
/** The largest bell of a chime plays the C in the middle of a piano, and every other one the note that fits its size. */
const BELL = 5232

const between = (least: number, most: number): number => least + Math.random() * (most - least)
const times = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i))

/** Bits that jump off, one shortly after the other. */
const clinks = (count: number, low: number, high: number, spread: number, volume: number): Tone[] =>
  times(count, (i) => {
    const pitch = between(low, high)
    return { type: 'sine', from: pitch, to: pitch * 0.985, seconds: between(0.07, 0.26), volume: volume * between(0.5, 1), delay: i === 0 ? 0 : Math.random() ** 1.6 * spread }
  })

const ring = (note: number, volume: number): Tone[] =>
  PARTIALS.map(([higher, share, seconds]) => ({ type: 'sine', from: note * higher, to: note * higher * 0.998, seconds, volume: volume * share }))

/** One shot against the outside. */
export function hitSound({ thing, size }: Flotsam): Chord {
  switch (MATERIALS[thing]) {
    case 'bronze':
      return { tones: ring(BELL / size, 0.16), rushes: [{ filter: 'highpass', from: 3600, to: 2400, seconds: 0.03, volume: 0.08 }] }
    case 'silver':
      return { tones: ring(33_000 / size, 0.06), rushes: [] }
    case 'china':
    case 'glass':
      return { tones: clinks(1, 50_000 / size, 62_000 / size, 0, 0.09), rushes: [] }
    case 'steel':
      return { tones: [{ type: 'triangle', from: between(5200, 6400) / size, to: 2600 / size, seconds: 0.1, volume: 0.16 }], rushes: [{ filter: 'bandpass', from: 2300, to: 1100, seconds: 0.04, volume: 0.12 }] }
    case 'ice':
      return { tones: [], rushes: [{ filter: 'bandpass', from: between(2600, 3400), to: 1500, seconds: 0.07, volume: 0.2 }] }
    case 'flesh':
      return { tones: [{ type: 'sine', from: between(210, 260), to: 420, seconds: 0.12, volume: 0.14 }], rushes: [] }
    case 'down':
      return { tones: [], rushes: [{ filter: 'highpass', from: 4200, to: 2600, seconds: 0.06, volume: 0.06 }] }
  }
}

/** The end of it. */
export function breakSound({ thing, size }: Flotsam): Chord {
  switch (MATERIALS[thing]) {
    case 'china':
      return {
        tones: [...clinks(9, 36_000 / size, 92_000 / size, 0.55, 0.12), { type: 'triangle', from: 9000 / size, to: 5200 / size, seconds: 0.12, volume: 0.2 }],
        rushes: [{ filter: 'highpass', from: 5200, to: 2600, seconds: 0.16, volume: 0.42 }],
      }
    case 'glass':
      return {
        tones: clinks(12, 48_000 / size, 120_000 / size, 0.9, 0.075),
        rushes: [{ filter: 'highpass', from: 7000, to: 4200, seconds: 0.22, volume: 0.24 }],
      }
    case 'silver':
      return { tones: [...ring(33_000 / size, 0.12), ...ring(41_000 / size, 0.07)], rushes: [{ filter: 'highpass', from: 5200, to: 3600, seconds: 0.05, volume: 0.16 }] }
    case 'bronze':
      return {
        tones: [...ring(BELL / size, 0.2), ...ring((BELL / size) * 0.944, 0.13)],
        rushes: [{ filter: 'bandpass', from: 1900, to: 420, seconds: 0.4, volume: 0.42 }],
      }
    case 'steel':
      return {
        // Steel has no clear note. These are as far from a harmony as it gets.
        tones: [1, 1.41, 2.23, 3.07].map((higher, i): Tone => ({ type: 'triangle', from: (3400 / size) * higher, to: (2500 / size) * higher, seconds: 0.7 - i * 0.12, volume: 0.17 / (i + 1) })),
        rushes: [
          { filter: 'lowpass', from: 2100, to: 110, seconds: 0.5 + size * 0.012, volume: 0.55 },
          { filter: 'bandpass', from: 3300, to: 1500, seconds: 0.12, volume: 0.3 },
        ],
      }
    case 'ice':
      return {
        tones: clinks(7, 1500, 4200, 0.8, 0.06),
        rushes: [
          { filter: 'lowpass', from: 1700, to: 90, seconds: 0.9, volume: 0.6 },
          { filter: 'highpass', from: 6400, to: 3000, seconds: 0.5, volume: 0.18 },
        ],
      }
    case 'flesh':
      return {
        tones: [
          { type: 'sine', from: 3600 / size + 110, to: 48, seconds: 0.5, volume: 0.34 },
          ...times(5, (i): Tone => ({ type: 'sine', from: between(240, 420), to: between(620, 980), seconds: 0.09, volume: 0.1, delay: 0.06 + i * between(0.05, 0.1) })),
        ],
        rushes: [{ filter: 'bandpass', from: 900, to: 260, seconds: 0.45, volume: 0.3 }],
      }
    case 'down':
      return {
        tones: [{ type: 'sine', from: between(620, 740), to: 1180, seconds: 0.3, volume: 0.05 }],
        rushes: [{ filter: 'bandpass', from: 3600, to: 900, seconds: 0.5, volume: 0.2 }],
      }
  }
}
