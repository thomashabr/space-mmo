import { MathUtils, type Matrix4, Vector3 } from 'three'

/** A place on a skin, in the two numbers the skin is addressed by. */
export type Spot = readonly [u: number, v: number]

export interface Frame {
  point: Vector3
  /** Points away from the ship. */
  normal: Vector3
  /** How the point moves when `u` or `v` grows by one. */
  alongU: Vector3
  alongV: Vector3
}

/**
 * A curved surface addressed by two numbers, for example "meters from the nose"
 * and "degrees around". Armor is cut out of it, so every plate follows the same body.
 */
export class Skin {
  readonly at: (u: number, v: number) => Vector3
  /** Steps small enough to feel out how the surface leans. */
  private readonly probe: Spot
  private readonly side: 1 | -1

  /** `side` is 1 when turning from growing `u` to growing `v` runs counter-clockwise seen from outside. */
  constructor(at: Skin['at'], probe: Spot, side: 1 | -1) {
    this.at = at
    this.probe = probe
    this.side = side
  }

  frame(u: number, v: number): Frame {
    const [du, dv] = this.probe
    const point = this.at(u, v)
    const alongU = this.at(u + du, v).sub(point).divideScalar(du)
    const alongV = this.at(u, v + dv).sub(point).divideScalar(dv)
    const normal = new Vector3().crossVectors(alongU, alongV).multiplyScalar(this.side).normalize()
    return { point, normal, alongU, alongV }
  }

  /** Where a step of a few centimeters along the surface ends. */
  walk([u, v]: Spot, step: Vector3): Spot {
    const { alongU, alongV } = this.frame(u, v)
    const uu = alongU.dot(alongU)
    const vv = alongV.dot(alongV)
    const uv = alongU.dot(alongV)
    const byU = alongU.dot(step)
    const byV = alongV.dot(step)
    const area = uu * vv - uv * uv
    return [u + (byU * vv - byV * uv) / area, v + (byV * uu - byU * uv) / area]
  }

  /** Positive when the outline runs counter-clockwise seen from outside. */
  windingOf(outline: readonly Spot[]): number {
    let area = 0
    outline.forEach(([u, v], i) => {
      const [nextU, nextV] = outline[(i + 1) % outline.length]
      area += u * nextV - nextU * v
    })
    return area * this.side
  }

  /** A mirror image: the same addresses, but its outside faces the other way round. */
  turnedOver(at: Skin['at']): Skin {
    return new Skin(at, this.probe, this.side === 1 ? -1 : 1)
  }

  /** The same surface moved and turned somewhere else. */
  placed(matrix: Matrix4): Skin {
    return new Skin((u, v) => this.at(u, v).applyMatrix4(matrix), this.probe, this.side)
  }

  /** The same surface lifted off by a height that may differ from place to place. */
  raised(height: (u: number, v: number) => number): Skin {
    const lifted = (u: number, v: number) => {
      const { point, normal } = this.frame(u, v)
      return point.addScaledVector(normal, height(u, v))
    }
    return new Skin(lifted, this.probe, this.side)
  }
}

/**
 * Draws a smooth curve through measured rows. The first column is the position
 * along the body, the rest are whatever was measured there.
 */
export function curve(rows: readonly (readonly number[])[]): (at: number) => number[] {
  const slopes = rows.map((row, i) => row.map((_, k) => slopeAt(rows, i, k)))
  return (at) => {
    const last = rows.length - 2
    let i = 0
    while (i < last && at > rows[i + 1][0]) i++
    const from = rows[i]
    const to = rows[i + 1]
    const width = to[0] - from[0]
    const t = MathUtils.clamp((at - from[0]) / width, 0, 1)
    const t2 = t * t
    const t3 = t2 * t
    return from.slice(1).map((value, k) => {
      const rise = (to[k + 1] - value) * (3 * t2 - 2 * t3)
      const lean = slopes[i][k + 1] * (t3 - 2 * t2 + t) + slopes[i + 1][k + 1] * (t3 - t2)
      return value + rise + lean * width
    })
  }
}

/** Flat at peaks and never steeper than its surroundings, so the curve cannot bulge between rows. */
function slopeAt(rows: readonly (readonly number[])[], i: number, k: number): number {
  if (k === 0) return 1
  const slope = (a: number, b: number) => (rows[b][k] - rows[a][k]) / (rows[b][0] - rows[a][0])
  if (i === 0) return slope(0, 1)
  if (i === rows.length - 1) return slope(i - 1, i)
  const before = slope(i - 1, i)
  const after = slope(i, i + 1)
  if (before * after <= 0) return 0
  const limit = 3 * Math.min(Math.abs(before), Math.abs(after))
  return MathUtils.clamp((before + after) / 2, -limit, limit)
}

export interface Section {
  x: number
  y: number
  width: number
  top: number
  bottom: number
  /** 1 is an ellipse, less pushes the outline towards a box, more pinches its sides into a sharp edge. */
  edge: number
}

/**
 * A body along the Z axis. `u` is the position in meters, `v` goes around in
 * degrees: 0 is the right side, 90 the top, 180 the left side and -90 the belly.
 */
export function bodySkin(sectionAt: (z: number) => Section): Skin {
  return new Skin(
    (z, degrees) => {
      const { x, y, width, top, bottom, edge } = sectionAt(z)
      const angle = MathUtils.degToRad(degrees)
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const height = Math.sign(sin) * Math.abs(sin) ** edge * (sin > 0 ? top : bottom)
      return new Vector3(x + Math.sign(cos) * Math.abs(cos) ** Math.min(edge, 1) * width, y + height, z)
    },
    [0.01, 0.6],
    -1,
  )
}
