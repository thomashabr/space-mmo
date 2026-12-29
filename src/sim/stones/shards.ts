import { type Vec3, vec3 } from '../math.ts'
import { random, randomBetween } from '../random.ts'
import { noise } from './noise.ts'
import type { Sculpture, Stone, StoneFamily } from './stone.ts'

// Pieces of a shell as thin as porcelain: flat, bent a little and broken along straight
// lines. The glazed side faces +Y.

/** A stone whose edges are so sharp that the picture has to cut them out one by one. */
export interface Shard extends Stone {
  /** Distance from the middle to the edge of the piece, for an angle around the Y axis. */
  edgeAt: (angle: number) => number
  /** Half of it, compared to the radius of the piece. */
  thickness: number
  /** How far the edges hang below the middle. */
  bend: number
}

const NO_STRETCH: Vec3 = vec3(1, 1, 1)

interface Side {
  angle: number
  depth: number
}

/** A few straight breaks around the middle, scaled so that the farthest corner touches the sphere. */
function breakOff(seed: number, count: number): Shard['edgeAt'] {
  const dice = { randomState: seed * 9241 }
  const turn = random(dice) * Math.PI * 2
  const sides: Side[] = Array.from({ length: count }, (_, i) => ({
    angle: turn + ((i + randomBetween(dice, -0.28, 0.28)) / count) * Math.PI * 2,
    depth: randomBetween(dice, 0.46, 0.86),
  }))
  const straight = (angle: number): number => {
    let edge = Infinity
    for (const side of sides) {
      const facing = Math.cos(angle - side.angle)
      if (facing > 0.05) edge = Math.min(edge, side.depth / facing)
    }
    return edge
  }
  const farthest = Math.max(...Array.from({ length: 360 }, (_, i) => straight((i / 180) * Math.PI)))
  return (angle) => {
    const [x, z] = [Math.cos(angle), Math.sin(angle)]
    // Nothing ever breaks along a perfect line.
    const chips = noise(x * 5 + seed * 7.7, 0.5, z * 5) * 0.035 + noise(x * 17, seed * 3.1, z * 17) * 0.016
    return (straight(angle) / farthest) * (0.965 + chips)
  }
}

function cut({ edgeAt, thickness, bend }: Pick<Shard, 'edgeAt' | 'thickness' | 'bend'>): Sculpture {
  return (x, y, z) => {
    const across = Math.max(Math.hypot(x, z), 1e-6)
    const edge = edgeAt(Math.atan2(z, x)) / across
    // The piece hangs down like an umbrella: y = -bend * r^2, and so much above and below it.
    const fall = bend * across * across
    const over = Math.sqrt(y * y + 4 * fall * thickness)
    const under = y * y - 4 * fall * thickness
    const above = y > 0 ? (2 * thickness) / (y + over) : (over - y) / (2 * fall)
    const below = y < 0 && under > 0 ? (2 * thickness) / (Math.sqrt(under) - y) : Infinity
    return Math.min(edge, above, below)
  }
}

function createShard(seed: number, sides: number, thickness: number, bend: number): Shard {
  const plan = { edgeAt: breakOff(seed, sides), thickness, bend }
  return { ...plan, surface: cut(plan), proportions: NO_STRETCH }
}

export const shards: StoneFamily<Shard> = {
  stones: [createShard(1, 5, 0.075, 0.24), createShard(2, 6, 0.085, 0.2), createShard(3, 4, 0.07, 0.22), createShard(4, 7, 0.09, 0.3), createShard(5, 3, 0.085, 0.16)],
  boulders: [0, 1, 3],
  // So thin that a ball would stop ships far away from them.
  shapedFrom: 14,
  // Nothing grows here. What broke off last still floats beside the rest.
  offspring: { away: [0.98, 1.12], size: [0.28, 0.46] },
}
