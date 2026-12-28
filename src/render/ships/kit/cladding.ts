import { type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three'
import type { Fitting } from './assembly.ts'
import { patch } from './outline.ts'
import { block } from './parts.ts'
import { cutPlate, type PlateStyle } from './plate.ts'
import { bodySkin, type Section, type Skin, type Spot } from './skin.ts'

// Large hulls need hundreds of plates and nobody wants to place them by hand.

/** What a plate is painted with. */
export type Pot = Pick<Fitting, 'color' | 'swatch'>

export interface Cladding {
  /** Where rows of plates meet, along the body in meters. */
  rows: readonly number[]
  /** Where the plates of one row meet, around the body in degrees. */
  columns: readonly number[]
  style: Partial<PlateStyle>
  /** Paint of each plate. Null leaves a hole with bare machinery behind it. */
  tone: (row: number, column: number) => Pot | string | null
  mirrored?: boolean
}

/** Anything that takes painted parts, no matter what else it can hold. */
interface PaintBox {
  add(layer: 'paint', plate: BufferGeometry, fitting: Fitting): unknown
}

export const evenly = (from: number, to: number, count: number): number[] =>
  Array.from({ length: count + 1 }, (_, i) => MathUtils.lerp(from, to, i / count))

/** Covers a whole body with armor. */
export function clad(ship: PaintBox, skin: Skin, { rows, columns, style, tone, mirrored = false }: Cladding): void {
  for (let row = 0; row < rows.length - 1; row++) {
    for (let column = 0; column < columns.length - 1; column++) {
      const pot = tone(row, column)
      if (!pot) continue
      ship.add('paint', cutPlate(skin, patch(rows[row], rows[row + 1], columns[column], columns[column + 1]), style), { ...(typeof pot === 'string' ? { color: pot } : pot), mirrored })
    }
  }
}

/** A body stretched between two points. Its length is measured from the first one, its top faces up. */
export function limb(from: Vector3, to: Vector3, sectionAt: (z: number) => Section): Skin {
  const turn = new Matrix4().lookAt(to, from, Math.abs(to.x - from.x) + Math.abs(to.z - from.z) < 1 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0))
  return bodySkin(sectionAt).placed(turn.setPosition(from))
}

/** Lit windows. They tell the eye how large a hull is. `size` is width along the body, height and thickness. */
export function windowsOn(skin: Skin, spots: readonly Spot[], [length, height, depth]: readonly [number, number, number]): BufferGeometry[] {
  return spots.map((spot) => {
    const { point, normal, alongU } = skin.frame(...spot)
    const along = alongU.normalize()
    // In this order, otherwise the boxes would turn inside out.
    const side = new Vector3().crossVectors(normal, along)
    return block(height, depth, length, Math.min(height, depth) * 0.2).applyMatrix4(new Matrix4().makeBasis(side, normal, along).setPosition(point))
  })
}
