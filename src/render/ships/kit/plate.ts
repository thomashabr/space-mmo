import { type BufferGeometry, ShapeUtils, Vector2, Vector3 } from 'three'
import { Sheet } from './sheet.ts'
import type { Skin, Spot } from './skin.ts'

// Armor plates: pieces cut out of a skin, lifted off it and given a thickness.
// Everything is measured in meters on the surface, no matter how the skin is addressed.

export interface PlateStyle {
  /** How high the outer face floats above the skin. */
  lift: number
  /** How far the sides reach down from the outer face. */
  depth: number
  /** Free space along the outline. The gap between two neighbours is twice as wide. */
  gap: number
  bevel: number
  /** Corners get cut off this far from their tip. */
  cut: number
  /** How far scratches spread from the edges. */
  worn: number
  /** Longest side of a triangle. Tightly curved places need a shorter one. */
  step: number
  /** The same wherever the skin is flat, for walls as large as a house. */
  flat: number
  holes: readonly (readonly Spot[])[]
}

const STANDARD: PlateStyle = {
  lift: 0.05,
  depth: 0.1,
  gap: 0.022,
  bevel: 0.016,
  cut: 0,
  worn: 0.07,
  step: 0.26,
  flat: 0,
  holes: [],
}

/** Triangles may be this much longer than `step` before they are split. */
const STRETCH = 1.4
/** A skin counts as flat if it stays this close to a straight line, as a share of its length. */
const FLATNESS = 0.004

interface Ring {
  inset: number
  height: number
  wear: number
  /** Which way the ring faces: 0 is sideways, 1 is out like the plate itself. */
  up: number
}

export function cutPlate(skin: Skin, outline: readonly Spot[], style: Partial<PlateStyle> = {}): BufferGeometry {
  const look = { ...STANDARD, ...style }
  const sheet = new Sheet()
  const place = createDetailRuler(skin, outline)
  const loops = [
    cutCorners(skin, wind(skin, outline, 1), look.cut),
    ...look.holes.map((hole) => wind(skin, hole, -1)),
  ]
  const contours = loops.map((corners) => raiseEdge(sheet, skin, corners, look, place))
  fillTop(sheet, skin, contours, look, place)
  return sheet.cut()
}

/** Holes run the other way round than outlines, so that "inwards" always means into the plate. */
function wind(skin: Skin, outline: readonly Spot[], direction: 1 | -1): readonly Spot[] {
  return skin.windingOf(outline) * direction > 0 ? outline : outline.toReversed()
}

function cutCorners(skin: Skin, corners: readonly Spot[], cut: number): readonly Spot[] {
  if (cut === 0) return corners
  return corners.flatMap((corner, i) => {
    const towards = (other: Spot): Spot => {
      const share = Math.min(cut / distance(skin, corner, other), 0.45)
      return blend(corner, other, share)
    }
    return [towards(corners.at(i - 1) ?? corner), towards(corners[(i + 1) % corners.length])]
  })
}

/** Builds the side wall and the bevel. Returns the outline of what is left for the top. */
function raiseEdge(sheet: Sheet, skin: Skin, corners: readonly Spot[], look: PlateStyle, place: Ruler): Spot[] {
  const sides = corners.map((corner, i) => distance(skin, corner, corners[(i + 1) % corners.length]))
  const room = Math.min(...sides) * 0.2
  const rings: Ring[] = [
    { inset: look.gap, height: look.lift - look.depth, wear: 0.25, up: 0 },
    { inset: look.gap, height: look.lift - look.bevel, wear: 0.95, up: 0 },
    { inset: look.gap + look.bevel, height: look.lift, wear: 1, up: 1 },
    { inset: look.gap + look.bevel + Math.min(look.worn, room), height: look.lift, wear: 0, up: 1 },
  ]
  const outlines = rings.map(({ inset }) => insetCorners(skin, corners, inset))
  const top: Spot[] = []
  corners.forEach((_, i) => {
    const k = (i + 1) % corners.length
    const pieces = countPieces(skin, corners[i], corners[k], sides[i], look)
    const rows = rings.map((ring, r) =>
      Array.from({ length: pieces + 1 }, (__, piece) => {
        const spot = blend(outlines[r][i], outlines[r][k], piece / pieces)
        const { point, normal } = skin.frame(...spot)
        return { spot, normal, point: point.addScaledVector(normal, ring.height) }
      }),
    )
    for (let r = 0; r < rings.length - 1; r++) {
      for (let piece = 0; piece < pieces; piece++) {
        const [a, b, c, d] = [rows[r][piece], rows[r][piece + 1], rows[r + 1][piece + 1], rows[r + 1][piece]]
        const along = new Vector3().subVectors(rows[1][piece + 1].point, rows[1][piece].point).normalize()
        const corner = ({ spot, point, normal }: typeof a, ring: Ring) => {
          const facing = ring.up === 1 ? normal : new Vector3().crossVectors(along, normal).normalize()
          sheet.corner(point, facing, place(spot), ring.wear)
        }
        corner(a, rings[r])
        corner(b, rings[r])
        corner(c, rings[r + 1])
        corner(a, rings[r])
        corner(c, rings[r + 1])
        corner(d, rings[r + 1])
      }
    }
    top.push(...rows[rings.length - 1].slice(0, -1).map(({ spot }) => spot))
  })
  return top
}

/** Into how many parts one side of a plate has to be cut to follow the skin. */
function countPieces(skin: Skin, from: Spot, to: Spot, length: number, { step, flat }: PlateStyle): number {
  const few = Math.max(1, Math.ceil(length / Math.max(step, flat)))
  const isFlat = Array.from({ length: few }, (_, i) => isStraight(skin, blend(from, to, i / few), blend(from, to, (i + 1) / few))).every(Boolean)
  return isFlat ? few : Math.max(1, Math.ceil(length / step))
}

function isStraight(skin: Skin, a: Spot, b: Spot): boolean {
  const [from, to] = [skin.at(...a), skin.at(...b)]
  const slack = from.distanceTo(to) * FLATNESS
  return [0.25, 0.5, 0.75].every((t) => skin.at(...blend(a, b, t)).distanceTo(from.clone().lerp(to, t)) <= slack)
}

/** Moves an outline into the plate by the same distance everywhere. */
function insetCorners(skin: Skin, corners: readonly Spot[], inset: number): Spot[] {
  return corners.map((corner, i) => {
    const { normal, alongU, alongV } = skin.frame(...corner)
    const inwards = (from: Spot, to: Spot): Vector3 => {
      const along = alongU.clone().multiplyScalar(to[0] - from[0]).addScaledVector(alongV, to[1] - from[1])
      return new Vector3().crossVectors(normal, along).normalize()
    }
    const before = inwards(corners.at(i - 1) ?? corner, corner)
    const after = inwards(corner, corners[(i + 1) % corners.length])
    // Very sharp corners would otherwise shoot far into the plate.
    const reach = inset / Math.max(1 + before.dot(after), 0.3)
    return skin.walk(corner, before.add(after).multiplyScalar(reach))
  })
}

function fillTop(sheet: Sheet, skin: Skin, contours: Spot[][], look: PlateStyle, place: Ruler): void {
  const spots = contours.flat()
  const [outline, ...holes] = contours.map((contour) => contour.map((spot) => new Vector2(...place(spot))))
  const faces = subdivide(skin, spots, ShapeUtils.triangulateShape(outline, holes), look)
  const vertices = spots.map((spot) => {
    const { point, normal } = skin.frame(...spot)
    return { point: point.addScaledVector(normal, look.lift), normal, detail: place(spot) }
  })
  for (const face of faces) {
    const outwards = skin.windingOf(face.map((index) => spots[index])) > 0
    for (const index of outwards ? face : face.toReversed()) {
      const { point, normal, detail } = vertices[index]
      sheet.corner(point, normal, detail, 0)
    }
  }
}

/** Splits long edges until the triangles can follow the curved surface. Adds new spots to the list. */
function subdivide(skin: Skin, spots: Spot[], faces: number[][], { step, flat }: PlateStyle): number[][] {
  const points = spots.map((spot) => skin.at(...spot))
  // Neighbours share the same middle point, otherwise cracks would open between them.
  const middles = new Map<number, number>()
  const middleOf = (a: number, b: number): number | null => {
    const length = points[a].distanceTo(points[b])
    if (length <= step * STRETCH || (length <= flat * STRETCH && isStraight(skin, spots[a], spots[b]))) return null
    const key = Math.min(a, b) * 65536 + Math.max(a, b)
    let index = middles.get(key)
    if (index === undefined) {
      const spot = blend(spots[a], spots[b], 0.5)
      index = spots.push(spot) - 1
      points.push(skin.at(...spot))
      middles.set(key, index)
    }
    return index
  }
  let pending = faces
  const done: number[][] = []
  while (pending.length > 0) {
    const next: number[][] = []
    for (const [a, b, c] of pending) {
      const ab = middleOf(a, b)
      const bc = middleOf(b, c)
      const ca = middleOf(c, a)
      if (ab === null && bc === null && ca === null) done.push([a, b, c])
      else next.push(...split([a, b, c], [ab, bc, ca]))
    }
    pending = next
  }
  return done
}

function split([a, b, c]: number[], [ab, bc, ca]: (number | null)[]): number[][] {
  if (ab !== null && bc !== null && ca !== null) return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]
  // Turn the triangle until its first edge is split and the last one is whole.
  if (ab === null || ca !== null) return split([b, c, a], [bc, ca, ab])
  if (bc === null) return [[a, ab, c], [ab, b, c]]
  return [[a, ab, c], [ab, b, bc], [ab, bc, c]]
}

type Ruler = (spot: Spot) => [number, number]

/** Measures positions on the plate in meters. Each plate starts elsewhere, so no two show the same details. */
function createDetailRuler(skin: Skin, outline: readonly Spot[]): Ruler {
  const sum = outline.reduce(([u, v], spot) => [u + spot[0], v + spot[1]], [0, 0])
  const [u, v] = [sum[0] / outline.length, sum[1] / outline.length]
  const { alongU, alongV } = skin.frame(u, v)
  const [scaleU, scaleV] = [alongU.length(), alongV.length()]
  const shift = Math.abs(Math.sin(u * 12.9898 + v * 78.233) * 43758.5453) % 1
  return (spot) => [(spot[0] - u) * scaleU + shift * 7.3, (spot[1] - v) * scaleV + shift * 3.9]
}

const blend = (a: Spot, b: Spot, t: number): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

function distance(skin: Skin, a: Spot, b: Spot): number {
  let total = 0
  let from = skin.at(...a)
  for (let i = 1; i <= 4; i++) {
    const to = skin.at(...blend(a, b, i / 4))
    total += from.distanceTo(to)
    from = to
  }
  return total
}
