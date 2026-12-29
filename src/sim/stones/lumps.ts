import { ROCKS } from '../config.ts'
import { smoothstep, type Vec3, vec3 } from '../math.ts'
import { random, randomBetween, randomDirection } from '../random.ts'
import { noise } from './noise.ts'
import { REACH, type Sculpture, type StoneFamily } from './stone.ts'

// Plain rock: lumps that lost a few slabs and took a few hits.

interface Bowl {
  direction: Vec3
  size: number
  depth: number
}

interface Cut {
  normal: Vec3
  depth: number
}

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
      if (over > 0) reach -= over * smoothstep(0, 0.03, over) * 0.94
    }
    reach += (Math.max(0, ridge) ** 2 - 0.35) * 0.034 + grain
    return Math.min(REACH.most, Math.max(REACH.least, reach))
  }
}

/** Lumps, slabs and splinters. */
const PROPORTIONS: readonly Vec3[] = [vec3(1, 0.86, 0.92), vec3(0.62, 0.74, 1.04), vec3(1.04, 0.5, 0.8), vec3(0.52, 1.06, 0.6), vec3(0.9, 0.72, 1)]

export const lumps: StoneFamily = {
  stones: PROPORTIONS.map((proportions, i) => ({ surface: carve(i + 1), proportions })),
  // Round enough
  boulders: [0, 1, 4],
  shapedFrom: ROCKS.mountain,
  // They grow into each other.
  offspring: { away: [0.55, 0.85], size: [0.42, 0.78] },
}
