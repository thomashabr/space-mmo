import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

/** Half the width and half the height of a body somewhere on its way. */
export type Girth = readonly [wide: number, high: number]

export interface Sweep {
  /** Asked from 0 at one end to 1 at the other. */
  way: (t: number) => Vector3
  girth: (t: number) => Girth
  rows: number
  sides: number
  /** The side that stays on top. */
  up?: Vector3
  /** Pushes a point of the outline out or in. `around` is its angle, 0 on the right and a quarter turn on top. */
  bulge?: (t: number, around: number) => number
}

const UP = new Vector3(0, 1, 0)
/** Shortest step to tell which way a curve goes. */
const PROBE = 0.004

/** 0 at both ends, 1 in between. `share` of the whole is needed to get there, along a quarter of a circle. */
export function rounded(t: number, share: number): number {
  const inwards = Math.min(1, Math.min(t, 1 - t) / share)
  return Math.sqrt(1 - (1 - inwards) ** 2)
}

/** A soft body along a curve, without any edges. It closes at both ends, where the rows crowd because it has to be round. */
export function sweep({ way, girth, rows, sides, up = UP, bulge = () => 1 }: Sweep): BufferGeometry {
  // A ring for every row in between, then both tips.
  const head = (rows - 1) * sides
  const tail = head + 1
  const positions = new Float32Array((head + 2) * 3)
  const [along, side, top, point] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  for (let row = 1; row < rows; row++) {
    const s = row / rows
    const t = s - (Math.sin(s * Math.PI * 2) / (Math.PI * 2)) * 0.72
    const middle = way(t)
    along.copy(way(Math.min(1, t + PROBE))).sub(way(Math.max(0, t - PROBE))).normalize()
    side.crossVectors(along, up).normalize()
    top.crossVectors(side, along)
    const [wide, high] = girth(t)
    for (let i = 0; i < sides; i++) {
      const around = (i / sides) * Math.PI * 2
      const reach = bulge(t, around)
      point.copy(middle).addScaledVector(side, Math.cos(around) * wide * reach).addScaledVector(top, Math.sin(around) * high * reach)
      point.toArray(positions, ((row - 1) * sides + i) * 3)
    }
  }
  way(0).toArray(positions, head * 3)
  way(1).toArray(positions, tail * 3)
  const faces: number[] = []
  const last = (rows - 2) * sides
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides
    faces.push(head, i, next, last + i, tail, last + next)
    for (let near = 0; near < last; near += sides) {
      const far = near + sides
      faces.push(near + i, far + i, near + next, near + next, far + i, far + next)
    }
  }
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)).setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}
