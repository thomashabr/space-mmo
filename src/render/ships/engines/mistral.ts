import { Color, RingGeometry } from 'three'
import { flameOf } from '../../effects/plume.ts'
import { around, block, turned } from '../kit/parts.ts'
import { tintAlong, TONE } from '../kit/tones.ts'
import type { EngineModel } from './model.ts'

/** Mistral: a long spike in the middle of the fire shapes the flame into a needle. */
export const mistral: EngineModel = {
  build(engine) {
    const shroud = turned([[4.95, 0.42], [5, 0.535], [5.2, 0.53], [5.62, 0.47], [5.63, 0.45], [5.2, 0.47], [5.05, 0.465], [5.03, 0.1]], 40)
    engine.add('metal', tintAlong(shroud, [[5, '#9d9a94'], [5.3, '#b0977a'], [5.62, '#7b6a94']]))
    const spike = turned([[4.95, 0.34], [5.25, 0.35], [5.55, 0.31], [5.95, 0.205], [6.4, 0.1], [6.8, 0.03], [6.95, 0.006]], 32)
    engine.add('metal', tintAlong(spike, [[5.1, '#d8cbb4'], [5.7, '#b98f6c'], [6.2, '#8a6b95'], [6.9, '#5570ad']]))
    const seams = [5.72, 6.06, 6.4].map((z, i) => turned([[z, 0.02], [z, 0.284 - i * 0.082], [z + 0.025, 0.277 - i * 0.082], [z + 0.025, 0.02]], 28))
    engine.add('metal', seams, { color: TONE.gunmetal })
    engine.add('metal', around(block(0.05, 0.03, 0.42, 0.01, 0.8).rotateX(0.13).translate(0, 0.525, 5.36), 14), { color: TONE.gunmetal })
    engine.add('glow', new RingGeometry(0.34, 0.465, 40).translate(0, 0, 5.1))
  },
  joint: 4.95,
  girth: 0.56,
  swing: 0.045,
  mouths: [{ x: 0, y: 0, z: 5.5, radius: 0.46 }],
  flame: flameOf(new Color('#c3c4ff'), 2.1, 0.55),
}
