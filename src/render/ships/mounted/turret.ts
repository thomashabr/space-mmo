import { TorusGeometry, Vector3 } from 'three'
import { SHIPS } from '../../../sim/config.ts'
import type { Assembly } from '../kit/assembly.ts'
import { coreOf } from '../kit/loft.ts'
import { patch } from '../kit/outline.ts'
import { block, gunBarrel, pipe, piston } from '../kit/parts.ts'
import { cutPlate } from '../kit/plate.ts'
import { bodySkin } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'
import { PIRATE_PAINT } from '../pirate-paint.ts'
import type { MountedLayer } from './index.ts'

const RADIUS = 4.7
const HEIGHT = 0.5

/** An eyeball sitting in the deck. The whole ball turns, so it needs no moving joints. */
const ball = bodySkin((z) => {
  const radius = Math.sqrt(Math.max(RADIUS * RADIUS - z * z, 0.01))
  return { x: 0, y: HEIGHT, width: radius, top: radius, bottom: radius, edge: 1 }
})
const PLATE = { lift: 0.24, depth: 0.42, gap: 0.09, bevel: 0.08, cut: 0.5, worn: 0.34, step: 1 }

export function buildTurret(part: Assembly<MountedLayer>): void {
  const { x, y, z } = SHIPS.turret.hardpoints[0].position
  const { bone, rust, slate, charcoal } = PIRATE_PAINT
  part.add('metal', coreOf(ball, -4.6, 4.6, 0.12, 14, 28), { color: TONE.graphite })

  part.add('paint', cutPlate(ball, patch(-3.5, 0.4, 14, 66), PLATE), { ...slate, mirrored: true })
  part.add('paint', cutPlate(ball, patch(0.6, 3.9, 14, 70), PLATE), { ...charcoal, mirrored: true })
  part.add('paint', cutPlate(ball, patch(-3, 2.6, -48, 9), PLATE), { ...charcoal, mirrored: true })
  part.add('paint', cutPlate(ball, patch(-1.8, 3.4, 77, 103), { ...PLATE, lift: 0.5, depth: 0.6 }), { ...rust })
  part.add('paint', cutPlate(ball, patch(-2.9, -0.6, 26, 54), { ...PLATE, lift: 0.52, depth: 0.3, cut: 0.7 }), { ...bone, mirrored: true })

  part.add('metal', gunBarrel(7.8, 0.36, 7).map((piece) => piece.translate(x, y, z)), { color: TONE.steel, mirrored: true })
  part.add('metal', block(1.5, 1.7, 3.6, 0.2, 0.86).translate(x, y, -3.1), { color: TONE.gunmetal, mirrored: true })
  part.add('metal', block(2.1, 1.2, 2.2, 0.16).translate(0, y, -3.9), { color: TONE.soot })
  part.add('glow', block(1.3, 0.2, 0.2, 0.05).translate(0, y + 0.1, -5.05))
  part.add('glow', block(0.5, 0.18, 0.18, 0.04).translate(1.5, y + 1.5, 3.7), { mirrored: true })

  const { sleeve, rod } = piston(new Vector3(3.5, y - 1.2, -1), new Vector3(x + 0.75, y - 0.7, -5.2), 0.22)
  part.add('metal', sleeve, { color: TONE.gunmetal, mirrored: true })
  part.add('metal', rod, { color: TONE.steel, mirrored: true })
  part.add('metal', pipe([new Vector3(1.1, 2.6, -3.4), new Vector3(1.9, 4, -1.6), new Vector3(2.6, 4, 1), new Vector3(2.4, 2.6, 3.6)], 0.16), {
    color: TONE.copper,
    mirrored: true,
  })
  part.add('metal', new TorusGeometry(5, 0.62, 8, 30).rotateX(Math.PI / 2).translate(0, -1.6, 0), { color: TONE.soot })
}
