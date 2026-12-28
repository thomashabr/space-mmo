import { MathUtils, type Vector3 } from 'three'
import { limb } from '../../ships/kit/cladding.ts'
import { coreOf } from '../../ships/kit/loft.ts'
import { cutPlate } from '../../ships/kit/plate.ts'
import { curve } from '../../ships/kit/skin.ts'
import { DARK_STONE, SLAB, STONE } from '../ancients.ts'
import type { Section } from '../structure.ts'
import { heatAlong } from './heat.ts'

export interface BurningFeather {
  /** Half of the width at the widest place, and half of the thickness. */
  width: number
  thickness: number
  /** How far its middle bends up. */
  bend: number
  /** Heat at the root and at the tip. */
  heat: readonly [number, number]
  mirrored?: boolean
  /** Colors of the plates near the root and near the tip. */
  stones?: readonly [string, string]
}

/** Half of the width along the feather compared to its widest place. */
const outline = curve([[0, 0.32], [0.35, 0.54], [0.72, 1], [0.9, 0.62], [1, 0.07]])
/** Where plates begin and end along the feather. */
const PLATES = [[0.02, 0.3], [0.31, 0.58], [0.59, 0.82]] as const

/** A slender feather. Its plates leave the edges free, so it burns along its outline. */
export function addBurningFeather(body: Section, root: Vector3, tip: Vector3, look: BurningFeather): void {
  const { width, thickness, bend, heat, mirrored = false, stones = [STONE, DARK_STONE] } = look
  const length = root.distanceTo(tip)
  const blade = limb(root, tip, (z) => {
    const [share] = outline(z / length)
    return { x: 0, y: Math.sin((z / length) * Math.PI) * bend, width: width * share, top: thickness, bottom: thickness, edge: 1 }
  })
  const core = coreOf(blade, length * 0.01, length * 0.99, thickness * 0.15, 12, 12)
  body.add('glow', heatAlong(core, (point) => MathUtils.mapLinear(point.distanceTo(root), 0, length, ...heat)), { mirrored })

  const style = { ...SLAB, lift: thickness * 0.35, depth: thickness * 0.5, gap: thickness * 0.15, bevel: thickness * 0.12, worn: thickness * 0.8, cut: 0, step: width * 1.2 }
  for (const [from, to] of PLATES) {
    for (const face of [90, -90]) {
      const corners = [[from, -48], [to, -48], [to + 0.05, 0], [to, 48], [from, 48]] as const
      const plate = cutPlate(blade, corners.map(([share, turn]) => [share * length, face + turn] as const), style)
      body.add('paint', plate, { color: stones[from > 0.5 ? 1 : 0], mirrored })
    }
  }
}
