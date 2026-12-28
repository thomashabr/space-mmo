import { type Vec3, vec3 } from './math.ts'
import { random, randomBetween, randomDirection } from './random.ts'

// The shapes of rocks: lumps that lost a few slabs and took a few hits. The picture draws
// them, and the rules use them for mountains, where nobody should bump into thin air.

/** How far a surface reaches from its middle in a direction. The direction has to be one long. */
export type Sculpture = (x: number, y: number, z: number) => number

interface Bowl {
  direction: Vec3
  size: number
  depth: number
}

interface Cut {
  normal: Vec3
  depth: number
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10)

function shuffled(): Uint8Array {
  const dice = { randomState: 1204 }
  const order = Uint8Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const k = Math.floor(random(dice) * (i + 1))
    ;[order[i], order[k]] = [order[k], order[i]]
  }
  return Uint8Array.from({ length: 512 }, (_, i) => order[i & 255])
}
const ORDER = shuffled()

function slope(hash: number, x: number, y: number, z: number): number {
  const h = hash & 15
  const u = h < 8 ? x : y
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z
  return (h & 1 ? -u : u) + (h & 2 ? -v : v)
}

/** Perlin's noise, from -1 to 1. */
function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [dx, dy, dz] = [x - i, y - j, z - k]
  const [u, v, w] = [fade(dx), fade(dy), fade(dz)]
  const a = ORDER[i & 255] + (j & 255)
  const b = ORDER[(i & 255) + 1] + (j & 255)
  const layer = (up: 0 | 1): number => {
    const [aa, ab, ba, bb] = [ORDER[a & 255], ORDER[(a + 1) & 255], ORDER[b & 255], ORDER[(b + 1) & 255]]
    const h = (k & 255) + up
    return mix(
      mix(slope(ORDER[aa + h], dx, dy, dz - up), slope(ORDER[ba + h], dx - 1, dy, dz - up), u),
      mix(slope(ORDER[ab + h], dx, dy - 1, dz - up), slope(ORDER[bb + h], dx - 1, dy - 1, dz - up), u),
      v,
    )
  }
  return mix(layer(0), layer(1), w)
}

const step = (value: number, from: number, to: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** The farthest and the closest point any surface may have. */
export const REACH = { least: 0.62, most: 1.12 } as const

function carve(seed: number): Sculpture {
  const dice = { randomState: seed * 7919 }
  const bowls: Bowl[] = Array.from({ length: 9 }, (_, i) => ({
    direction: randomDirection(dice),
    size: i < 2 ? randomBetween(dice, 0.42, 0.62) : randomBetween(dice, 0.12, 0.3),
    depth: randomBetween(dice, 0.1, 0.17),
  }))
  const cuts: Cut[] = Array.from({ length: 13 }, (_, i) => ({ normal: randomDirection(dice), depth: i < 5 ? randomBetween(dice, 0.7, 0.86) : randomBetween(dice, 0.86, 0.99) }))
  const shift = random(dice) * 50

  return (x, y, z) => {
    const crest = 1 - Math.abs(noise(x * 3.1 + shift, y * 3.1, z * 3.1))
    const ridge = 1 - Math.abs(noise(x * 9.7, y * 9.7 + shift, z * 9.7)) * 1.6
    const grain = noise(x * 19.3 + shift, y * 19.3, z * 19.3) * 0.022 + noise(x * 41.1, y * 41.1, z * 41.1 + shift) * 0.012
    const swell = noise(x * 2.6, y * 2.6 + shift, z * 2.6)
    let reach = 1.01 + noise(x * 1.2 + shift, y * 1.2, z * 1.2) * 0.4 + swell * 0.17 + crest * crest * 0.1
    for (const { direction, size, depth } of bowls) {
      const d = Math.acos(Math.min(1, Math.max(-1, x * direction.x + y * direction.y + z * direction.z))) / size
      if (d > 1.6) continue
      reach -= d < 1 ? (1 - d * d) * depth * size * 1.6 : 0
      reach += Math.exp(-(((d - 1) * 4.5) ** 2)) * depth * size * 0.45
    }
    // Broken faces are nearly flat, but they buckle and their edges have been worn round.
    for (const { normal, depth } of cuts) {
      const along = x * normal.x + y * normal.y + z * normal.z
      if (along <= 0.1) continue
      const over = reach - (depth + swell * 0.16 + crest * 0.05 - 0.04) / along
      if (over > 0) reach -= over * step(over, 0, 0.03) * 0.94
    }
    reach += (Math.max(0, ridge) ** 2 - 0.35) * 0.034 + grain
    return Math.min(REACH.most, Math.max(REACH.least, reach))
  }
}

/** Lumps, slabs and splinters. The longest side always fills the sphere the rules know. */
const PROPORTIONS: readonly Vec3[] = [vec3(1, 0.86, 0.92), vec3(0.62, 0.74, 1.04), vec3(1.04, 0.5, 0.8), vec3(0.52, 1.06, 0.6), vec3(0.9, 0.72, 1)]

export interface Stone {
  surface: Sculpture
  /** Stretches the sculpture along its own axes. */
  proportions: Vec3
}

export const STONES: readonly Stone[] = PROPORTIONS.map((proportions, i) => ({ surface: carve(i + 1), proportions }))
/** Stones round enough to be a mountain. */
export const BOULDERS = [0, 1, 4] as const

/** Distance from the middle of a stone to its surface, in multiples of its radius. The direction is given in its own axes. */
export function reachOfStone({ surface, proportions }: Stone, x: number, y: number, z: number): number {
  // The sculpture was carved round and stretched afterwards.
  const [sx, sy, sz] = [x / proportions.x, y / proportions.y, z / proportions.z]
  const length = Math.hypot(sx, sy, sz) || 1
  return (surface(sx / length, sy / length, sz / length) / length) * Math.hypot(x, y, z)
}
