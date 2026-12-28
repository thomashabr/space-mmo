import { MathUtils } from 'three'
import { flameOf } from '../../effects/plume.ts'
import { LIGHT } from '../../palette.ts'
import { around, turned } from '../kit/parts.ts'
import { cutPlate } from '../kit/plate.ts'
import { bodySkin, curve, type Spot } from '../kit/skin.ts'
import { tintAlong, TONE } from '../kit/tones.ts'
import type { EngineModel } from './model.ts'
import { addBurner } from './parts.ts'

const PETALS = 14

const radiusAt = curve([[3.4, 0.79], [4.2, 0.75], [5.1, 0.65]])
const skin = bodySkin((z) => {
  const [radius] = radiusAt(z)
  return { x: 0, y: 0, width: radius, top: radius, bottom: radius, edge: 1 }
})

/** Trade wind, the engine from the shipyard: a ring of petals around a steady fire. */
export const tradewind: EngineModel = {
  build(engine) {
    const half = 180 / PETALS
    const outer: Spot[] = [[3.62, -half], [4.7, -half], [5.02, 0], [4.7, half], [3.62, half]]
    const inner: Spot[] = [[3.7, -half], [4.7, -half], [4.94, 0], [4.7, half], [3.7, half]]
    const petal = cutPlate(skin, outer, { lift: 0.03, depth: 0.05, gap: 0.01, bevel: 0.01, worn: 0.03, step: 0.3 })
    const underPetal = cutPlate(skin, inner, { lift: -0.028, depth: 0.03, gap: 0.004, bevel: 0.006, worn: 0.02, step: 0.3 })
    // Heat colors the metal: straw first, then violet and blue.
    const heat = [[3.6, '#aaa59c'], [4.2, '#b09a7c'], [4.6, '#94748a'], [5, '#5f6f9c']] as const
    engine.add('metal', around(tintAlong(petal, heat), PETALS))
    engine.add('metal', around(underPetal, PETALS, MathUtils.degToRad(half)), { color: TONE.gunmetal })
    engine.add('metal', turned([[3.5, 0.66], [4.86, 0.63], [4.88, 0.6], [4.3, 0.57], [4, 0.56], [3.98, 0.1]], 36), { color: TONE.gunmetal })
    addBurner(engine, 4, 0.57)
  },
  joint: 3.5,
  girth: 0.82,
  swing: 0.06,
  mouths: [{ x: 0, y: 0, z: 5, radius: 0.6 }],
  flame: flameOf(LIGHT.friend),
}
