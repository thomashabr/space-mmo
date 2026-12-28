import { type BufferGeometry, TorusGeometry, Vector3 } from 'three'
import type { Assembly } from '../kit/assembly.ts'
import { patch } from '../kit/outline.ts'
import { around, block, pipe, turned } from '../kit/parts.ts'
import { cutPlate } from '../kit/plate.ts'
import { bodySkin, curve } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'
import { PIRATE_PAINT } from '../pirate-paint.ts'
import type { MountedLayer } from './index.ts'

const PETALS = 6

const bell = curve([[-10, 7.2], [-6, 8.7], [0, 9], [6, 7.6], [10.5, 4.4]])
const shell = bodySkin((z) => {
  const [radius] = bell(z)
  return { x: 0, y: 0, width: radius, top: radius, bottom: radius, edge: 1 }
})

/** Built along the Z axis like everything turned on a lathe, then stood up. */
const upright = (parts: BufferGeometry | BufferGeometry[]): BufferGeometry[] => [parts].flat().map((part) => part.rotateX(-Math.PI / 2))

/** A glowing coil held by steel petals. It feeds the field that protects the heart. */
export function buildGenerator(part: Assembly<MountedLayer>): void {
  const { bone, rust, charcoal } = PIRATE_PAINT
  part.add(
    'metal',
    upright(turned([[-13, 4], [-13, 8.4], [-11, 8.4], [-10.4, 6], [-6.6, 5.6], [-6.2, 4.6], [6, 4.6], [6.4, 5.4], [8.4, 5], [9.4, 3], [12, 1.4], [12.4, 0.4]], 26)),
    { color: TONE.gunmetal },
  )
  const coils = [-4.6, -2.3, 0, 2.3, 4.6].map((z) => new TorusGeometry(5.1, 0.62, 8, 30).translate(0, 0, z))
  part.add('glow', upright(coils))
  part.add('metal', upright(around(block(0.7, 1, 13, 0.16).translate(0, 6.2, 0), PETALS, Math.PI / PETALS)), { color: TONE.graphite })

  const style = { lift: 0.2, depth: 0.6, gap: 0.05, bevel: 0.12, cut: 0.4, worn: 0.5, step: 1.6 }
  const lower = cutPlate(shell, [[-10, 74], [-10, 106], [-1.5, 101], [-1.5, 79]], style)
  const upper = cutPlate(shell, [[-1.1, 80], [-1.1, 100], [6.4, 96], [10, 90], [6.4, 84]], { ...style, cut: 0 })
  part.add('paint', upright(around(lower, PETALS)), { ...charcoal })
  part.add('paint', upright(around(upper, PETALS)), { ...bone })
  part.add('paint', upright(around(cutPlate(shell, patch(-8.4, -4.6, 82, 98), { ...style, lift: 0.5, depth: 0.4 }), PETALS)), { ...rust })

  const hose = pipe([new Vector3(5, 5.4, 5.6), new Vector3(7.4, 7.6, 1), new Vector3(7.4, 7.4, -6), new Vector3(5.6, 5.4, -11)], 0.36)
  part.add('metal', upright(around(hose, 3)), { color: TONE.copper })
  part.add('glow', upright(turned([[12, 0.4], [12.3, 0.9], [13.1, 0.9], [13.4, 0.2]], 12)))
}
