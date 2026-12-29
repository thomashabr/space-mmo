import { type Vec3, vec3 } from '../math.ts'
import { random } from '../random.ts'
import { noise } from './noise.ts'
import type { Sculpture, Stone, StoneFamily } from './stone.ts'

// Sugar, or something that grows like it: cubes whose edges grew faster than their
// faces, which leaves a staircase in the middle of each.

/** A square terrace that reaches from its outer edge to the one of the next step. */
export interface Step {
  /** Its outer edge, from 0 in the middle of a face to 1 at the edge of the cube. */
  out: number
  /** Distance from the middle of the cube. */
  height: number
}

/** A stone with such straight edges that the picture has to build it step by step. */
export interface Crystal extends Stone {
  /** Steps from the edge inwards, for the faces +x, -x, +y, -y, +z and -z. */
  faces: readonly (readonly Step[])[]
}

interface Cube {
  seed: number
  proportions: Vec3
  steps: number
  depth: number
}

/** Half of an edge. A corner of the cube reaches just as far as the sphere. */
const HALF = 0.645
/** Width of the rim around a staircase, counted from the middle of the face. */
const RIM = 0.86

/** No face is quite like the others. */
function dig({ seed, steps, depth }: Cube): Crystal['faces'] {
  const dice = { randomState: seed * 3331 }
  return Array.from({ length: 6 }, () => {
    const share = 0.45 + 0.55 * random(dice)
    const stairs = Array.from({ length: steps }, (_, i) => ({ out: RIM - i / steps, height: HALF * (1 - ((i + 1) / steps) * depth * share) }))
    return [{ out: 1, height: HALF }, ...stairs.filter(({ out }) => out > 0)]
  })
}

function carve(faces: Crystal['faces'], seed: number): Sculpture {
  const shift = seed * 13.7
  return (x, y, z) => {
    const sides = [Math.abs(x), Math.abs(y), Math.abs(z)]
    const largest = Math.max(...sides)
    const axis = sides.indexOf(largest)
    const face = axis * 2 + ([x, y, z][axis] < 0 ? 1 : 0)
    // 0 in the middle of a face, 1 at its edge
    const out = Math.max(sides[(axis + 1) % 3], sides[(axis + 2) % 3]) / largest
    let height = HALF
    for (const step of faces[face]) if (out <= step.out) height = step.height
    return (height + noise(x * 9 + shift, y * 9, z * 9) * 0.008) / largest
  }
}

const CUBES: readonly Cube[] = [
  { seed: 1, proportions: vec3(1, 1, 1), steps: 5, depth: 0.3 },
  { seed: 2, proportions: vec3(1, 0.72, 0.88), steps: 4, depth: 0.22 },
  { seed: 3, proportions: vec3(0.62, 0.66, 1), steps: 4, depth: 0.26 },
  { seed: 4, proportions: vec3(0.94, 0.94, 0.9), steps: 7, depth: 0.42 },
]

function grow(cube: Cube): Crystal {
  const faces = dig(cube)
  return { faces, surface: carve(faces, cube.seed), proportions: cube.proportions }
}

export const cubes: StoneFamily<Crystal> = {
  stones: CUBES.map(grow),
  boulders: [0, 1, 3],
  shapedFrom: 40,
  offspring: { away: [0.6, 0.86], size: [0.4, 0.66] },
}
