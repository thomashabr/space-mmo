import { coreOf } from '../../ships/kit/loft.ts'
import { block, turned } from '../../ships/kit/parts.ts'
import { cutPlate } from '../../ships/kit/plate.ts'
import { bodySkin } from '../../ships/kit/skin.ts'
import { TONE } from '../../ships/kit/tones.ts'
import { DARK_STONE, SLAB, STONE } from '../ancients.ts'
import { createSection, type Section } from '../structure.ts'
import { heatAlong } from './heat.ts'

/** Meters from one vertebra of an open wing to the next. */
export const VERTEBRA = 21.25

/** One link of the arm along the Z axis, front up. The far end is narrower and slides under the next link. */
export function buildVertebra(): Section {
  const link = createSection()
  const half = VERTEBRA / 2
  const skin = bodySkin((z) => {
    const width = 17 - ((z + half) / VERTEBRA) * 1.8
    return { x: 0, y: 0, width, top: width * 0.86, bottom: width * 0.74, edge: 0.92 }
  })
  link.add('metal', turned([[-half - 3, 8], [-half - 2, 13], [half + 1, 12], [half + 3, 8]], 18), { color: TONE.graphite })
  link.add('glow', heatAlong(coreOf(skin, -half + 1, half - 1, 2.6, 3, 28), () => 0.72))

  const slab = { ...SLAB, depth: 3.4, gap: 0.42, step: 12 }
  const [back, front] = [-half - 1.5, half + 2.2]
  // A shield in front with a ridge, wedges above and below, and a plain back.
  link.add('paint', cutPlate(skin, [[back, 52], [front - 5, 52], [front, 90], [front - 5, 128], [back, 128]], { ...slab, lift: 2.6, cut: 0 }), { color: STONE })
  link.add('paint', cutPlate(skin, [[back + 1, 6], [front - 3, 6], [front - 6, 49], [back + 1, 49]], slab), { color: STONE, mirrored: true })
  link.add('paint', cutPlate(skin, [[back + 1, -48], [front - 3, -48], [front - 3, 2], [back + 1, 2]], { ...slab, cut: 2 }), { color: DARK_STONE, mirrored: true })
  link.add('paint', cutPlate(skin, [[back + 1, -132], [front - 2, -132], [front - 2, -51], [back + 1, -51]], { ...slab, cut: 2 }), { color: DARK_STONE })
  link.add('metal', block(5, 3.4, VERTEBRA * 0.72, 0.8, 0.5).translate(0, 17.4, 0), { color: TONE.titanium })
  return link
}
