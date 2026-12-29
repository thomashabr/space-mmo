import { smoothstep, type Vec3, vec3 } from '../math.ts'
import { random } from '../random.ts'
import { noise } from './noise.ts'
import { REACH, type Sculpture, type StoneFamily } from './stone.ts'

// Birdseed for something far too large to be a bird: husks with a sharp tip and ridges
// along their sides. The tip points along +Y.

interface Husk {
  seed: number
  proportions: Vec3
  /** 0 is a round grain, 1 has a tip like a sunflower seed. */
  tip: number
  ridges: number
  /** Depth of the seam along which the husk has burst open. */
  split: number
}

/** Radians from the end within which the husk narrows to its tip. */
const NECK = 0.95
const BELLY = 0.8

function grow({ seed, tip, ridges, split }: Husk): Sculpture {
  const shift = random({ randomState: seed * 6151 }) * 50
  return (x, y, z) => {
    const fromTip = Math.acos(Math.min(1, Math.max(-1, y)))
    const round = Math.sqrt(Math.max(0, 1 - y * y))
    const angle = Math.atan2(z, x)
    const swell = noise(x * 1.7 + shift, y * 1.7, z * 1.7)
    // Without a tip the grain fills its sphere anyway.
    const full = BELLY + (1 - tip) * 0.2
    let reach = full + tip * (REACH.most - full) * Math.max(0, 1 - fromTip / NECK) ** 1.25 + swell * 0.06
    // Ridges run from end to end, fade out there and are never quite straight.
    const wander = noise(x * 2.1, y * 2.1 + shift, z * 2.1) * 0.9
    reach += Math.cos(angle * ridges + wander * 2) * 0.026 * round ** 1.5
    reach += (1 - Math.abs(noise(x * 6.3 + shift, y * 1.9, z * 6.3))) ** 3 * 0.02
    reach += noise(x * 23 + shift, y * 11, z * 23) * 0.012
    if (split > 0) {
      const beside = Math.abs(angle + wander * 0.16)
      reach -= split * Math.exp(-((beside / 0.17) ** 2)) * smoothstep(-0.7, 0.1, y) * smoothstep(0.02, 0.3, round)
    }
    return Math.min(REACH.most, Math.max(REACH.least, reach))
  }
}

const HUSKS: readonly Husk[] = [
  { seed: 1, proportions: vec3(0.6, 1, 0.38), tip: 1, ridges: 9, split: 0 },
  { seed: 2, proportions: vec3(0.5, 1, 0.33), tip: 1, ridges: 7, split: 0.2 },
  { seed: 3, proportions: vec3(0.86, 0.94, 0.84), tip: 0.25, ridges: 13, split: 0.13 },
  { seed: 4, proportions: vec3(0.68, 1, 0.46), tip: 0.85, ridges: 11, split: 0.24 },
]

export const seeds: StoneFamily = {
  stones: HUSKS.map((husk) => ({ surface: grow(husk), proportions: husk.proportions })),
  boulders: [0, 1, 3],
  shapedFrom: 34,
  offspring: { away: [0.5, 0.8], size: [0.4, 0.62] },
}
