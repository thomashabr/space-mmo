import { Color, MathUtils, Vector3 } from 'three'
import { flameOf } from '../../effects/plume.ts'
import type { HullBox } from '../hulls/fittings.ts'
import { loft, tubeRib } from '../kit/loft.ts'
import { around, block, piston, turned } from '../kit/parts.ts'
import { cutPlate, type PlateStyle } from '../kit/plate.ts'
import type { Spot } from '../kit/skin.ts'
import { tintAlong, TONE } from '../kit/tones.ts'
import type { EngineModel } from './model.ts'
import { addBurner, cowlSkin } from './parts.ts'

const paddleSkin = cowlSkin([[3.9, 0.66], [4.5, 0.62], [5.4, 0.47]], 0.8)
const JOINT = 3.35
const BALL = 0.72

/** Whirlwind: a ball joint and four paddles that bend the flame wherever the pilot looks. */
export const whirlwind: EngineModel = {
  build(engine) {
    const ball = Array.from({ length: 9 }, (_, i): [number, number] => {
      const reach = -0.1 + i * 0.075
      return [JOINT + reach, Math.sqrt(BALL ** 2 - reach ** 2)]
    })
    engine.add('metal', turned([...ball, [JOINT + 0.52, 0.42]], 36), { color: TONE.steel })
    const frame = loft([[3.78, 0.5], [3.78, 0.64], [3.82, 0.68], [4.02, 0.68], [4.06, 0.64], [4.06, 0.5]].map(([z, radius]) => tubeRib(new Vector3(0, 0, z), radius, 32, 0.55)))
    engine.add('metal', frame, { color: TONE.graphite })
    addPaddles(engine)
    engine.add('metal', turned([[4, 0.6], [4.42, 0.55], [4.44, 0.52], [4.2, 0.5], [4.06, 0.5], [4.04, 0.1]], 36), { color: TONE.gunmetal })
    addBurner(engine, 4.08, 0.5)
  },
  joint: JOINT,
  girth: 0.78,
  swing: 0.34,
  mouths: [{ x: 0, y: 0, z: 4.55, radius: 0.5 }],
  flame: flameOf(new Color('#86f7e2'), 0.85, 0.12),
}

function addPaddles(engine: HullBox): void {
  const outline: Spot[] = [[4.1, -37], [4.85, -34], [5.35, -17], [5.35, 17], [4.85, 34], [4.1, 37]]
  const style: Partial<PlateStyle> = { gap: 0.006, bevel: 0.014, worn: 0.05, step: 0.2 }
  const inside = paddleSkin.turnedOver(paddleSkin.at)
  const heat = [[4.1, '#a6a29a'], [4.6, '#b0977a'], [5, '#8f6f86'], [5.35, '#5b6d9e']] as const
  const outer = cutPlate(paddleSkin, outline, { ...style, lift: 0.06, depth: 0.08 })
  const inner = cutPlate(inside, outline, { ...style, lift: 0.02, depth: 0.04 })
  engine.add('metal', around(tintAlong(outer, heat), 4))
  engine.add('metal', around(tintAlong(inner, [[4.1, '#5a5f63'], [5.35, '#8c8f98']]), 4))
  const hinge = turned([[-0.36, 0.05], [-0.34, 0.07], [0.34, 0.07], [0.36, 0.05]], 12).rotateY(Math.PI / 2).translate(0, 0.7, 4.08)
  const { sleeve, rod } = piston(new Vector3(0.12, 0.78, 3.86), new Vector3(0.12, 0.72, 4.72), 0.045)
  const twin = [sleeve, rod].map((part) => part.clone().translate(-0.24, 0, 0))
  engine.add('metal', around(hinge, 4), { color: TONE.gunmetal })
  engine.add('metal', [sleeve, twin[0]].flatMap((part) => around(part, 4)), { color: TONE.graphite })
  engine.add('metal', [rod, twin[1]].flatMap((part) => around(part, 4)), { color: TONE.steel })
  engine.add('metal', around(block(0.34, 0.06, 0.12, 0.02).translate(0, 0.7, 4.72), 4), { color: TONE.gunmetal })
  // A strip between the paddles covers the corner.
  const corner = block(0.2, 0.035, 0.7, 0.012, 0.6).rotateX(MathUtils.degToRad(7)).translate(0, 0.66, 4.5)
  engine.add('metal', around(corner, 4, Math.PI / 4), { color: TONE.graphite })
}
