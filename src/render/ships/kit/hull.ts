import { type BufferGeometry, CatmullRomCurve3, MathUtils, Vector3 } from 'three'
import { loft } from './loft.ts'
import { bodySkin, type Section, Skin, type Spot } from './skin.ts'

// Hulls built in space have no use for smooth curves. They are lofted between cuts with
// straight sides, so armor lies on them in flat slabs that meet at hard edges.

export type Corner = readonly [x: number, y: number]

/** One cut through a hull. Its corners run clockwise when `right` points right and `up` points up. */
interface Cut {
  origin: Vector3
  right: Vector3
  up: Vector3
  /** Armor asks for millions of places and each of them needs only two corners, so nobody computes the rest. */
  corner: (index: number) => Corner
}

/** An outline that is the same on both sides, given by its right half from top to bottom. */
export const symmetric = (half: readonly Corner[]): Corner[] => [...half, ...half.toReversed().map(([x, y]): Corner => [-x, y])]

export const scaled = (outline: readonly Corner[], x: number, y = x, [dx, dy]: Corner = [0, 0]): Corner[] =>
  outline.map(([cx, cy]): Corner => [cx * x + dx, cy * y + dy])

/** A regular outline whose first side looks up. */
export const regular = (sides: number, radius: number): Corner[] =>
  Array.from({ length: sides }, (_, i): Corner => {
    const angle = Math.PI / 2 - ((i - 0.5) / sides) * Math.PI * 2
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  })

/** Room left at the ends of a side, so that no plate looks around the corner. */
const EDGE = 0.006

/** A body with flat sides. Its skin is addressed by the way along it and by the number of a corner: 2.5 is the middle of the third side. */
export class Hull {
  readonly skin: Skin
  readonly sides: number
  private readonly cutAt: (u: number) => Cut
  private readonly step: number

  constructor(sides: number, cutAt: (u: number) => Cut, step = 0.01, skin?: Skin) {
    this.sides = sides
    this.cutAt = cutAt
    this.step = step
    this.skin = skin ?? new Skin((u, v) => this.at(u, v), [step, 0.002], 1)
  }

  /** The same hull with its surface lifted, for armor that stands off it. */
  raised(height: (u: number, v: number) => number): Hull {
    return new Hull(this.sides, this.cutAt, this.step, this.skin.raised(height))
  }

  private at(u: number, v: number): Vector3 {
    const { origin, right, up, corner } = this.cutAt(u)
    const { sides } = this
    const from = Math.floor(v)
    const [ax, ay] = corner(MathUtils.euclideanModulo(from, sides))
    const [bx, by] = corner(MathUtils.euclideanModulo(from + 1, sides))
    const t = v - from
    return origin.clone().addScaledVector(right, ax + (bx - ax) * t).addScaledVector(up, ay + (by - ay) * t)
  }

  /** A place on one side: along the body and across the side from 0 to 1. */
  spot(u: number, side: number, across: number): Spot {
    return [u, side + EDGE + across * (1 - EDGE * 2.5)]
  }

  /** The bare body under the armor. */
  core(from: number, to: number, depth: number, rows: number): BufferGeometry {
    return loft(
      Array.from({ length: rows + 1 }, (_, row) => {
        const { origin, right, up, corner } = this.cutAt(MathUtils.lerp(from, to, row / rows))
        const outline = Array.from({ length: this.sides }, (__, index) => corner(index))
        const middle = outline.reduce(([sumX, sumY], [x, y]) => [sumX + x / this.sides, sumY + y / this.sides], [0, 0])
        return outline.map(([x, y]) => {
          const [dx, dy] = [x - middle[0], y - middle[1]]
          const share = Math.max(0, 1 - depth / Math.max(Math.hypot(dx, dy), 1e-6))
          return origin.clone().addScaledVector(right, middle[0] + dx * share).addScaledVector(up, middle[1] + dy * share)
        })
      }),
    )
  }
}

/** Whatever armor can be laid on: a surface, and a way to find places on one of its sides. */
export type Plated = Pick<Hull, 'skin' | 'spot'>

/** A smooth body cut into equal sides, counted counter-clockwise from its right. */
export function rounded(sectionAt: (z: number) => Section, sides: number, lift: (z: number) => number = () => 0): Plated {
  const width = 360 / sides
  return { skin: bodySkin(sectionAt).raised(lift), spot: (z, side, across) => [z, (side + across) * width] }
}

export interface Station {
  at: number
  outline: readonly Corner[]
  /** Moves the whole cut. */
  shift?: Corner
}

/** Between two stations the outline changes evenly. */
function cornersBetween(stations: readonly Station[], at: number): Cut['corner'] {
  let i = 0
  while (i < stations.length - 2 && at > stations[i + 1].at) i++
  const [from, to] = [stations[i], stations[i + 1]]
  const t = (at - from.at) / (to.at - from.at)
  const [fromX, fromY] = from.shift ?? [0, 0]
  const [toX, toY] = to.shift ?? [0, 0]
  return (index) => {
    const [ax, ay] = from.outline[index]
    const [bx, by] = to.outline[index]
    return [MathUtils.lerp(ax + fromX, bx + toX, t), MathUtils.lerp(ay + fromY, by + toY, t)]
  }
}

const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const AHEAD = new Vector3(0, 0, -1)

/** A hull lying along the course, addressed by meters behind the middle of the ship. */
export const lying = (stations: readonly Station[]): Hull =>
  new Hull(stations[0].outline.length, (z) => ({ origin: new Vector3(0, 0, z), right: X, up: Y, corner: cornersBetween(stations, z) }))

/** A hull standing upright, addressed by its height. The outline is seen from above: right, and forward. */
export const standing = (stations: readonly Station[]): Hull =>
  new Hull(stations[0].outline.length, (y) => ({ origin: new Vector3(0, y, 0), right: X, up: AHEAD, corner: cornersBetween(stations, y) }))

/** A hull bent into a ring around the course, addressed by degrees. The outline is given as towards the stern, and outwards. */
export const ring = (radius: number, outlineAt: (degrees: number) => readonly Corner[]): Hull =>
  new Hull(outlineAt(0).length, (degrees) => {
    const angle = MathUtils.degToRad(degrees)
    const out = new Vector3(Math.cos(angle), Math.sin(angle), 0)
    const outline = outlineAt(degrees)
    return { origin: out.clone().multiplyScalar(radius), right: Z, up: out, corner: (index) => outline[index] }
  }, 0.05)

/**
 * A limb that follows a curve through the given points, addressed by meters from its root.
 * `outwards` is the way its back faces, everywhere the same or, for limbs that curl up, different from place to place.
 */
export function limbAlong(points: readonly Vector3[], outwards: Vector3 | ((place: Vector3) => Vector3), outlineAt: (share: number) => readonly Corner[]): Hull & { length: number } {
  const path = new CatmullRomCurve3([...points], false, 'centripetal')
  const length = path.getLength()
  const count = 160
  const places = path.getSpacedPoints(count)
  const frames = places.map((_, i) => {
    const along = new Vector3().subVectors(places[Math.min(i + 1, count)], places[Math.max(i - 1, 0)]).normalize()
    const right = new Vector3().crossVectors(typeof outwards === 'function' ? outwards(places[i]) : outwards, along).normalize()
    return { right, up: new Vector3().crossVectors(along, right) }
  })
  const hull = new Hull(outlineAt(0).length, (meters) => {
    const outline = outlineAt(MathUtils.clamp(meters / length, 0, 1))
    const place = MathUtils.clamp((meters / length) * count, 0, count - 1e-6)
    const i = Math.floor(place)
    const t = place - i
    return {
      origin: new Vector3().lerpVectors(places[i], places[i + 1], t),
      right: new Vector3().lerpVectors(frames[i].right, frames[i + 1].right, t).normalize(),
      up: new Vector3().lerpVectors(frames[i].up, frames[i + 1].up, t).normalize(),
      corner: (index) => outline[index],
    }
  })
  return Object.assign(hull, { length })
}
