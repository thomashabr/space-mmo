import { type BufferGeometry, Vector3 } from 'three'
import { turned } from '../kit/parts.ts'
import { cutPlate } from '../kit/plate.ts'
import { bodySkin, type Section, type Spot } from '../kit/skin.ts'

// Pieces several guns share. Guns are built around the axis of their barrel.

/** Armor shaped to the gun, painted like the rest of the ship. `sectionAt` describes the body it covers. */
export function cutFairing(sectionAt: (z: number) => Section, outlines: readonly Spot[][]): BufferGeometry[] {
  const skin = bodySkin(sectionAt)
  return outlines.map((outline) => cutPlate(skin, outline, { lift: 0.03, depth: 0.05, gap: 0.01, bevel: 0.012, cut: 0.05, worn: 0.05, step: 0.16 }))
}

/** A thick ring that clamps barrels together. */
export const clampRing = (z: number, radius: number, width: number, hole = 0.04): BufferGeometry =>
  turned([[z, hole], [z, radius - 0.02], [z + 0.02, radius], [z + width - 0.02, radius], [z + width, radius - 0.02], [z + width, hole]], 24)

export const point = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z)
