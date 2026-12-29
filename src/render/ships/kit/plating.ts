import { type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three'
import type { Fitting } from './assembly.ts'
import { createDice, type Dice } from './dice.ts'
import type { Plated } from './hull.ts'
import { block, turned } from './parts.ts'
import { cutPlate, type PlateStyle } from './plate.ts'
import type { Skin, Spot } from './skin.ts'

// Armor that lays itself out. One side of a hull is cut into plates of different sizes, some
// lose a corner, some stand higher than others and some carry a second, smaller plate.

/** Which color of the coat a plate takes. Null leaves a hole with machinery behind it. */
export const SWATCH = { main: 0, second: 1, accent: 2, dark: 3 } as const
export type Swatch = keyof typeof SWATCH

export interface Plating {
  side: number
  /** Covered part, along the hull in its own units and across the side from 0 to 1. */
  along: readonly [number, number]
  across?: readonly [number, number]
  /** Plates are cut until they are about this long, in meters. */
  size: number
  /** Chance that a large piece is left whole. */
  calm?: number
  /** Meters by which seams lean from the lower to the upper edge of the side. */
  slant?: number
  /** Least and greatest height above the hull. */
  lift?: readonly [number, number]
  /** Longest side of a triangle on a flat wall. Ships are too small to need it. */
  flat?: number
  /** Seams and scuffs, if they have to be seen from farther away than those of a ship. */
  edges?: Partial<Pick<PlateStyle, 'gap' | 'bevel' | 'worn'>>
  /** Share of plates that carry something. */
  busy?: number
  seed: number
  swatch: (place: { u: number; across: number; area: number; dice: Dice }) => Swatch | null
  layer?: 'paint' | 'decks'
  mirrored?: boolean
  copies?: number
}

export interface PlateBox {
  add(layer: 'paint' | 'decks' | 'metal' | 'works' | 'glow', parts: BufferGeometry | BufferGeometry[], fitting: Fitting): unknown
}

interface Piece {
  along: readonly [number, number]
  across: readonly [number, number]
}

const STYLE = { gap: 0.03, bevel: 0.045, worn: 0.16, step: 1.6 } as const
/** Smaller plates on top of others are less exposed. */
const SHELTERED = 0.625

export function plating(ship: PlateBox, hull: Plated, plan: Plating): void {
  const { side, along, across = [0, 1], size, calm = 0.3, slant = 0, lift = [0.1, 0.24], flat = 0, edges, busy = 0.4, seed, swatch, layer = 'paint', mirrored, copies } = plan
  const dice = createDice(seed)
  const style = { ...STYLE, flat, ...edges }
  const { alongU, alongV } = hull.skin.frame(...hull.spot(MathUtils.lerp(...along, 0.5), side, 0.5))
  // From here on everything is measured in meters, whatever the units of the hull are.
  const [unitU, unitV] = [alongU.length(), alongV.length()]
  const length = Math.abs(along[1] - along[0]) * unitU
  const width = (across[1] - across[0]) * unitV
  const spotAt = (x: number, y: number): Spot => {
    const share = MathUtils.clamp(across[0] + y / unitV, 0, 1)
    // The seams lean, but both ends of the armor stay straight.
    const room = Math.min(1, x / Math.max(Math.abs(slant), 1e-6), (length - x) / Math.max(Math.abs(slant), 1e-6))
    const shifted = x + slant * (y / width - 0.5) * room
    return hull.spot(along[0] + (shifted / unitU) * Math.sign(along[1] - along[0]), side, share)
  }
  for (const piece of cut({ along: [0, length], across: [0, width] }, size, calm, dice)) {
    const [x0, x1] = piece.along
    const [y0, y1] = piece.across
    const area = (x1 - x0) * (y1 - y0)
    const place = { u: MathUtils.lerp(...along, (x0 + x1) / 2 / length), across: MathUtils.lerp(...across, (y0 + y1) / 2 / width), area, dice }
    const tone = swatch(place)
    const height = MathUtils.lerp(...lift, dice())
    if (!tone) continue
    const fitting = { swatch: SWATCH[tone], mirrored, copies }
    ship.add(layer, cutPlate(hull.skin, outlineOf(piece, dice).map(([x, y]) => spotAt(x, y)), { ...style, lift: height, depth: height + 0.12 }), fitting)
    if (dice() > busy || Math.min(x1 - x0, y1 - y0) < 0.7) continue
    furnish(ship, hull.skin, piece, height, tone, spotAt, dice, style, { mirrored, copies })
  }
}

/** Cuts an area into pieces that do not look like a chessboard. */
function cut(piece: Piece, size: number, calm: number, dice: Dice): Piece[] {
  const [length, width] = [piece.along[1] - piece.along[0], piece.across[1] - piece.across[0]]
  const lengthwise = length > width * (0.9 + dice() * 0.7)
  const longest = lengthwise ? length : width
  if (longest < size * 1.25 || (longest < size * 2.4 && dice() < calm)) return [piece]
  const at = 0.3 + dice() * 0.4
  if (lengthwise) {
    const middle = MathUtils.lerp(...piece.along, at)
    return [
      ...cut({ ...piece, along: [piece.along[0], middle] }, size, calm, dice),
      ...cut({ ...piece, along: [middle, piece.along[1]] }, size, calm, dice),
    ]
  }
  const middle = MathUtils.lerp(...piece.across, at)
  return [
    ...cut({ ...piece, across: [piece.across[0], middle] }, size, calm, dice),
    ...cut({ ...piece, across: [middle, piece.across[1]] }, size, calm, dice),
  ]
}

/** Four corners, one or two of them sometimes cut off. */
function outlineOf({ along: [x0, x1], across: [y0, y1] }: Piece, dice: Dice): [number, number][] {
  const corners: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
  const reach = Math.min(x1 - x0, y1 - y0) * (0.22 + dice() * 0.3)
  const roll = dice()
  const first = Math.floor(dice() * 4)
  const chosen = roll < 0.5 ? [] : roll < 0.82 ? [first] : [first, (first + 2) % 4]
  return corners.flatMap((corner, i) => {
    if (!chosen.includes(i)) return [corner]
    const towards = (other: [number, number]): [number, number] => {
      const far = Math.hypot(other[0] - corner[0], other[1] - corner[1])
      return [corner[0] + ((other[0] - corner[0]) * reach) / far, corner[1] + ((other[1] - corner[1]) * reach) / far]
    }
    return [towards(corners[(i + 3) % 4]), towards(corners[(i + 1) % 4])]
  })
}

type Place = (x: number, y: number) => Spot

function furnish(ship: PlateBox, skin: Skin, { along: [x0, x1], across: [y0, y1] }: Piece, height: number, tone: Swatch, spotAt: Place, dice: Dice, style: Pick<PlateStyle, 'bevel' | 'worn' | 'step' | 'flat'>, fitting: Fitting): void {
  const [length, width] = [x1 - x0, y1 - y0]
  const roll = dice()
  if (roll < 0.45) {
    const [a, b] = [0.12 + dice() * 0.2, 0.6 + dice() * 0.28]
    const [c, d] = [0.14 + dice() * 0.2, 0.6 + dice() * 0.26]
    const second: Swatch = tone === 'dark' ? 'second' : dice() < 0.6 ? tone : 'second'
    const inner: Piece = { along: [x0 + length * a, x0 + length * b], across: [y0 + width * c, y0 + width * d] }
    ship.add('paint', cutPlate(skin, outlineOf(inner, dice).map(([x, y]) => spotAt(x, y)), { ...style, lift: height + 0.08, depth: 0.12, gap: 0, worn: style.worn * SHELTERED }), { ...fitting, swatch: SWATCH[second] })
    return
  }
  const at = fixtureAt(skin, spotAt(x0 + length * (0.3 + dice() * 0.4), y0 + width * (0.35 + dice() * 0.3)), height)
  const reach = Math.min(length, width)
  if (roll < 0.62) {
    const count = 2 + Math.floor(dice() * 3)
    const parts = Array.from({ length: count }, (_, i) => block(reach * 0.5, 0.14, reach * 0.12, 0.02).applyMatrix4(at.clone().multiply(new Matrix4().makeTranslation(0, 0.05, (i - (count - 1) / 2) * reach * 0.19))))
    ship.add('metal', parts, { ...fitting, color: '#6b7377' })
  } else if (roll < 0.76) {
    const dome = turned([[0.16, 0.05], [0.12, reach * 0.13], [0, reach * 0.18], [-0.05, reach * 0.18]], 12).rotateX(-Math.PI / 2).applyMatrix4(at)
    ship.add('metal', dome, { ...fitting, color: '#8b9294' })
  } else if (roll < 0.9) {
    ship.add('works', block(reach * 0.55, 0.22, reach * 0.8, 0.04, 0.9).applyMatrix4(at), { ...fitting, color: '#8b9294' })
  } else {
    ship.add('glow', block(reach * 0.05, 0.05, reach * 0.6, 0.01).applyMatrix4(at), { ...fitting, color: '#9fd4ff' })
  }
}

/** A place on top of a plate: Y points away from the hull, Z runs along it. */
export function fixtureAt(skin: Skin, spot: Spot, height: number): Matrix4 {
  const { point, normal, alongU } = skin.frame(...spot)
  const forward = alongU.normalize()
  return new Matrix4().makeBasis(new Vector3().crossVectors(normal, forward), normal, forward).setPosition(point.addScaledVector(normal, height))
}
