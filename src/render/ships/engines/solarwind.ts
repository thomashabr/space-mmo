import { type BufferGeometry, Color, MathUtils, RingGeometry, Vector3 } from 'three'
import { flameOf } from '../../effects/plume.ts'
import { loft, type Rib } from '../kit/loft.ts'
import { around, block, hoop, turned } from '../kit/parts.ts'
import { tintAlong, TONE } from '../kit/tones.ts'
import type { EngineModel } from './model.ts'

/** Solar wind: made by the builders of the gates. A corona, a ring and no part that anybody can explain. */
export const solarwind: EngineModel = {
  build(engine) {
    const outer = around(createPetal({ from: 3.92, to: 5.5, width: 0.17, radius: [0.6, 0.74, 0.96] }), 12)
    engine.add('metal', outer.map((petal) => tintAlong(petal, [[3.95, '#8d8372'], [4.7, '#c9b48d'], [5.2, '#d9a45f'], [5.5, '#8a5a5a']])))
    engine.add('metal', around(createPetal({ from: 3.92, to: 5.05, width: 0.13, radius: [0.5, 0.56, 0.62] }), 12, Math.PI / 12), { color: TONE.graphite })
    engine.add('glow', new RingGeometry(0.2, 0.5, 40).translate(0, 0, 4.02))
    engine.add('metal', turned([[3.95, 0.26], [4.2, 0.22], [4.55, 0.1], [4.75, 0.01]], 20), { color: TONE.titanium })
    // Held only by the light that passes through it
    engine.add('metal', hoop([[4.5, 0.93], [4.5, 1.01], [4.62, 1.01], [4.62, 0.93]], 44), { color: TONE.titanium })
    engine.add('metal', around(block(0.14, 0.07, 0.17, 0.015).translate(0, 1.01, 4.56), 12, Math.PI / 12), { color: TONE.gunmetal })
    engine.add('glow', hoop([[4.53, 0.915], [4.53, 0.932], [4.59, 0.932], [4.59, 0.915]], 44))
  },
  joint: 3.9,
  girth: 0.72,
  swing: 0.09,
  mouths: [{ x: 0, y: 0, z: 4.3, radius: 0.5 }],
  flame: flameOf(new Color('#ffeccb'), 2.3, 0.42),
}

/** One ray of the corona: a thin blade standing on the rim, opening outwards. `radius` is given at its root, middle and tip. */
function createPetal({ from, to, width, radius: [root, belly, tip] }: { from: number; to: number; width: number; radius: readonly [number, number, number] }): BufferGeometry {
  const steps = 7
  return loft(
    Array.from({ length: steps + 1 }, (_, i): Rib => {
      const share = i / steps
      const z = MathUtils.lerp(from, to, share)
      const radius = share < 0.5 ? MathUtils.lerp(root, belly, share * 2) : MathUtils.lerp(belly, tip, (share * 2 - 1) ** 1.3)
      const half = width * Math.max(0.05, Math.sin(Math.PI * MathUtils.lerp(0.3, 1, share)) ** 0.7)
      const thickness = MathUtils.lerp(0.022, 0.006, share)
      return [[1, 0], [0.5, 1], [-0.5, 1], [-1, 0], [-0.5, -1], [0.5, -1]].map(([across, up]) => new Vector3(across * half, radius + up * thickness, z))
    }),
  )
}
