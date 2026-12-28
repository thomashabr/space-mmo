import { MathUtils, Vector3 } from 'three'
import { clad } from '../../ships/kit/cladding.ts'
import { coreOf } from '../../ships/kit/loft.ts'
import { patch } from '../../ships/kit/outline.ts'
import { block, turned } from '../../ships/kit/parts.ts'
import { cutPlate } from '../../ships/kit/plate.ts'
import { bodySkin, curve, type Skin } from '../../ships/kit/skin.ts'
import { TONE } from '../../ships/kit/tones.ts'
import { DARK_STONE, SLAB, STONE } from '../ancients.ts'
import type { Section } from '../structure.ts'
import { addBurningFeather } from './burning-feather.ts'
import { heatAlong } from './heat.ts'

// The head of an eagle with a crown of burning feathers. Beak towards -Z.

const skull = (rows: readonly (readonly number[])[], edge = 0.92): Skin => {
  const at = curve(rows)
  return bodySkin((z) => {
    const [width, top, bottom, y] = at(z)
    return { x: 0, y, width, top, bottom, edge }
  })
}

const upper = skull([
  // position, half of the width, height above and below the middle, middle
  [-80, 0.7, 0.8, 1.2, 140], [-76, 3, 4.4, 3, 145], [-66, 6, 7.5, 3, 153], [-52, 9.4, 10, 5, 158.5], [-38, 13.5, 13, 8, 161],
  [-20, 18.5, 17, 14, 162], [-4, 19, 18, 17, 161], [12, 15, 15, 17, 158], [24, 8, 9, 12, 154],
])
const lower = skull([[-64, 0.8, 1, 1, 146], [-54, 4, 2, 2.6, 147.5], [-38, 8, 3, 5, 149], [-22, 11, 4, 6, 150], [-8, 10, 4, 6, 150]])

export function addHead(body: Section): void {
  body.add('glow', heatAlong(coreOf(upper, -77, 22, 1.6, 22, 30), ({ z }) => MathUtils.mapLinear(z, -80, 0, 0.35, 0.95)))
  body.add('metal', coreOf(lower, -63, -9, 0.6, 9, 18), { color: TONE.graphite })
  body.add('glow', block(9, 2, 40, 0.6).translate(0, 153, -38))

  const slab = { ...SLAB, lift: 0.9, depth: 2, gap: 0.3, bevel: 0.36, cut: 0, step: 6 }
  // The beak: a hooked blade along the ridge and one on each side
  body.add('paint', cutPlate(upper, [[-79, 40], [-42, 58], [-36, 90], [-42, 122], [-79, 140]], { ...slab, lift: 1.7 }), { color: STONE })
  body.add('paint', cutPlate(upper, [[-78, -26], [-40, -30], [-40, 22], [-46, 52], [-78, 36]], slab), { color: DARK_STONE, mirrored: true })
  body.add('paint', cutPlate(lower, [[-62, -90], [-24, -90], [-20, -6], [-62, -6]], slab), { color: DARK_STONE, mirrored: true })

  // Brows shade the eyes and run back into the crown.
  body.add('paint', cutPlate(upper, [[-39, 28], [-33, 62], [12, 70], [20, 44], [-6, 25], [-26, 19]], { ...slab, lift: 3.6, depth: 4.4 }), { color: STONE, mirrored: true })
  body.add('paint', cutPlate(upper, [[-38, -34], [-37, 0], [-24, -4], [-8, 12], [18, 30], [20, -34]], { ...slab, lift: 1.6, depth: 3 }), { color: STONE, mirrored: true })
  clad(body, upper, { rows: [-32, -14, 4, 20], columns: [66, 114], style: { ...slab, lift: 2 }, tone: (row) => (row === 1 ? DARK_STONE : STONE) })
  clad(body, upper, { rows: [-22, -4, 18], columns: [-90, -38], style: slab, tone: () => DARK_STONE, mirrored: true })
  // Two slits of light under the brows
  body.add('glow', cutPlate(upper, [[-34, 8], [-31, 22], [-13, 20], [-9, 13], [-22, 4]], { ...slab, lift: 1.2, depth: 2 }), { mirrored: true })
  // Nostrils
  body.add('metal', cutPlate(upper, patch(-49, -43, 30, 44), { ...slab, lift: 1.5, depth: 1 }), { color: TONE.soot, mirrored: true })

  addNeck(body)
  addCrown(body)
}

/** Vertebrae between the collar and the skull. */
function addNeck(body: Section): void {
  for (let i = 0; i < 4; i++) {
    const height = 124 + i * 7.5
    const size = 1 - i * 0.07
    const vertebra = turned([[-3, 12], [-2.4, 17.5], [2.2, 18.5], [3, 14]], 20).rotateX(-Math.PI / 2).scale(size, 1, size)
    body.add('metal', vertebra.translate(0, height, -6 - i * 2.4), { color: TONE.gunmetal })
  }
}

/** Seven long feathers standing up behind the brows, the middle one tallest. */
function addCrown(body: Section): void {
  for (let i = 0; i < 4; i++) {
    const side = i * 0.3
    const reach = 92 - i * 13
    const root = new Vector3(i * 4.4, 172 - i * 2.4, 2 + i * 1.5)
    const tip = root.clone().add(new Vector3(Math.sin(side) * 0.9, Math.cos(side), 0.78).normalize().multiplyScalar(reach))
    addBurningFeather(body, root, tip, { width: 7.4, thickness: 2, bend: 9, heat: [0.6, 1], mirrored: i > 0 })
  }
}
