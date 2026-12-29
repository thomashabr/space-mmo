import { type Vec3, vec3 } from '../math.ts'
import { random, randomBetween, randomDirection } from '../random.ts'
import { noise } from './noise.ts'
import { REACH, type Sculpture, type StoneFamily } from './stone.ts'

// What grows on the floor of the Aquarium: heaps of bubbles, and shells that stand open.

interface Knob {
  direction: Vec3
  /** Radians. */
  size: number
  height: number
  /** Share of the knob that is a hole. */
  mouth: number
}

interface Colony {
  seed: number
  proportions: Vec3
  count: number
  size: readonly [number, number]
  /** Chance that a knob is hollow. */
  open: number
}

const MOUTH = 0.52

/** Knobs spread over the whole colony without leaving a bald spot. */
function settle({ seed, count, size, open }: Colony): Knob[] {
  const dice = { randomState: seed * 4447 }
  const turn = random(dice) * Math.PI * 2
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count
    const angle = turn + i * 2.39996
    const round = Math.sqrt(1 - y * y)
    const aside = randomDirection(dice)
    const away = 0.62 * Math.sqrt(4 / count)
    const [px, py, pz] = [Math.cos(angle) * round + aside.x * away, y + aside.y * away, Math.sin(angle) * round + aside.z * away]
    const length = Math.hypot(px, py, pz)
    return {
      direction: vec3(px / length, py / length, pz / length),
      size: randomBetween(dice, ...size),
      height: randomBetween(dice, 0.16, 0.34),
      mouth: random(dice) < open ? MOUTH : 0,
    }
  })
}

function grow(colony: Colony): Sculpture {
  const knobs = settle(colony)
  const shift = colony.seed * 17.3
  return (x, y, z) => {
    let reach = 0.7 + noise(x * 2.3 + shift, y * 2.3, z * 2.3) * 0.08
    for (const { direction, size, height, mouth } of knobs) {
      const away = Math.acos(Math.min(1, Math.max(-1, x * direction.x + y * direction.y + z * direction.z))) / size
      if (away >= 1) continue
      let top = 0.72 + height * Math.sqrt(1 - away * away)
      // A lip stands around every mouth.
      if (mouth > 0) top -= away < mouth ? (1 - (away / mouth) ** 2) * 0.24 : Math.exp(-(((away - mouth) * 9) ** 2)) * -0.035
      reach = Math.max(reach, top)
    }
    reach += noise(x * 13 + shift, y * 13, z * 13) * 0.018 + noise(x * 31, y * 31 + shift, z * 31) * 0.01
    return Math.min(REACH.most, Math.max(REACH.least, reach))
  }
}

const COLONIES: readonly Colony[] = [
  { seed: 1, proportions: vec3(1, 0.84, 0.95), count: 30, size: [0.34, 0.6], open: 0 },
  { seed: 2, proportions: vec3(0.96, 0.7, 1), count: 22, size: [0.38, 0.66], open: 0.75 },
  { seed: 3, proportions: vec3(0.72, 1, 0.76), count: 46, size: [0.24, 0.42], open: 0.4 },
  { seed: 4, proportions: vec3(1, 0.46, 0.92), count: 26, size: [0.32, 0.6], open: 0.55 },
]

export const corals: StoneFamily = {
  stones: COLONIES.map((colony) => ({ surface: grow(colony), proportions: colony.proportions })),
  boulders: [0, 1, 3],
  shapedFrom: 90,
  offspring: { away: [0.6, 0.86], size: [0.36, 0.7] },
}
