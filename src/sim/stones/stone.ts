import type { Vec3 } from '../math.ts'

// What all shapes of rocks have in common. The picture draws them, and the rules use
// them for large ones, where nobody should bump into thin air.

/** How far a surface reaches from its middle in a direction. The direction has to be one long. */
export type Sculpture = (x: number, y: number, z: number) => number

/** The farthest and the closest point any surface may have. */
export const REACH = { least: 0.62, most: 1.12 } as const

export interface Stone {
  surface: Sculpture
  /** Stretches the sculpture along its own axes. The longest side always fills the sphere the rules know. */
  proportions: Vec3
}

/** All stones of a kind, and how they behave. */
export interface StoneFamily<S extends Stone = Stone> {
  stones: readonly S[]
  /** Those that make a good mountain. */
  boulders: readonly number[]
  /** From this radius on, in meters, a rock keeps still and has its real shape. Smaller ones tumble and pass for balls. */
  shapedFrom: number
  /** A mountain has a few others around it: how far from its middle, and how large, both compared to itself. */
  offspring: { away: readonly [number, number]; size: readonly [number, number] }
}

/** Distance from the middle of a stone to its surface, in multiples of its radius. The direction is given in its own axes. */
export function reachOfStone({ surface, proportions }: Stone, x: number, y: number, z: number): number {
  // The sculpture was carved round and stretched afterwards.
  const [sx, sy, sz] = [x / proportions.x, y / proportions.y, z / proportions.z]
  const length = Math.hypot(sx, sy, sz) || 1
  return (surface(sx / length, sy / length, sz / length) / length) * Math.hypot(x, y, z)
}
