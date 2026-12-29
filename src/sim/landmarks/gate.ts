import { GATE_RADIUS } from '../atlas.ts'
import { beads } from '../giant-shape.ts'
import { type Vec3, vec3 } from '../math.ts'
import type { Sphere } from '../types.ts'
import { ring } from './spheres.ts'

const THICKNESS = 34
/** Spires that hold a gate in its place: directions around the hoop in radians, and meters from its middle. */
export const ANCHORS = { angles: [1.571, 3.735, 5.69], from: GATE_RADIUS + 32, to: GATE_RADIUS + 452 } as const

/** A hoop, its middle has to stay free. */
export const gate: Sphere[] = [
  ...ring(GATE_RADIUS, THICKNESS, 88),
  ...ANCHORS.angles.flatMap((angle) => {
    const on = (reach: number): Vec3 => vec3(Math.cos(angle) * reach, Math.sin(angle) * reach, 0)
    const { from, to } = ANCHORS
    return beads(on(from), on((from + to) / 2), 38, 36).concat(beads(on((from + to) / 2), on(to), 17, 20))
  }),
]
