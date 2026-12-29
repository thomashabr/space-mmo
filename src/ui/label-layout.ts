import { clamp } from '../sim/math.ts'

// Finds room for names on the map, so that new places never need a position for their name.

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** Something round that wants its name beside it. All sizes are pixels. */
export interface Named {
  x: number
  y: number
  radius: number
  /** How far to the side it really reaches, rings of a planet included. */
  reach: number
  /** Size of the name. */
  width: number
  height: number
}

export type Side = (typeof SIDES)[number]

export interface Label {
  side: Side
  box: Box
}

/** The first side that is free wins. */
const SIDES = ['right', 'left', 'below', 'above'] as const
/** Pixels between a ring and its name. */
const BESIDE = 13
const BELOW = 9
/** Headlines and buttons want some air around them, rings of others a little. */
const AIR = 16
const ELBOW = 4
/** Words cut off by the edge of the screen are worse than words that touch something. */
const EDGE_WEIGHT = 5
/** Share of a name that may be covered before another side is worth it. */
const TOLERANCE = 0.03

function boxOn(side: Side, { x, y, radius, reach, width, height }: Named, room: Box): Box {
  const isBeside = side === 'right' || side === 'left'
  const beside = side === 'right' ? x + reach + BESIDE : x - reach - BESIDE - width
  const left = isBeside ? beside : clamp(x - width / 2, room.left, Math.max(room.left, room.right - width))
  const stacked = side === 'below' ? y + radius + BELOW : y - radius - BELOW - height
  const top = isBeside ? y - height / 2 : stacked
  return { left, top, right: left + width, bottom: top + height }
}

const inflate = ({ left, top, right, bottom }: Box, by: number): Box => ({ left: left - by, top: top - by, right: right + by, bottom: bottom + by })

const areaOf = ({ left, top, right, bottom }: Box): number => Math.max(0, right - left) * Math.max(0, bottom - top)

const common = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
})

/** Gives every name the side where it covers the least. `taken` is what already lies on the screen. */
export function placeLabels(named: readonly Named[], room: Box, taken: readonly Box[]): Label[] {
  const rings = named.map(({ x, y, radius, reach }) => ({ left: x - reach, top: y - radius, right: x + reach, bottom: y + radius }))
  const obstacles = [...taken.map((box) => inflate(box, AIR)), ...rings.map((box) => inflate(box, ELBOW))]
  return named.map((one) => {
    const labels = SIDES.map((side) => {
      const box = boxOn(side, one, room)
      const covered = obstacles.reduce((sum, obstacle) => sum + areaOf(common(box, obstacle)), 0)
      const cost = covered + (areaOf(box) - areaOf(common(box, room))) * EDGE_WEIGHT
      return { side, box, cost: cost > areaOf(box) * TOLERANCE ? cost : 0 }
    })
    const { side, box } = labels.reduce((best, label) => (label.cost < best.cost ? label : best))
    obstacles.push(box)
    return { side, box }
  })
}
