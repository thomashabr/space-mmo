import { type BufferGeometry, CircleGeometry, Color, MathUtils, Vector3 } from 'three'
import { flameOf } from '../../effects/plume.ts'
import type { HullBox } from '../hulls/fittings.ts'
import { around, block, hoop, pipe, turned } from '../kit/parts.ts'
import { tintAlong, TONE } from '../kit/tones.ts'
import type { EngineModel } from './model.ts'

/** Three small nozzles instead of a large one, on a circle around the axis. */
const NOZZLES = [90, 210, 330].map((degrees) => {
  const angle = MathUtils.degToRad(degrees)
  return { x: Math.cos(angle) * 0.4, y: Math.sin(angle) * 0.4 }
})
const BASE = 3.72

/** Monsoon: a reactor with so much to give that one flame is not enough. */
export const monsoon: EngineModel = {
  build(engine) {
    const floor = turned([[3.6, 0.1], [3.6, 0.74], [BASE - 0.02, 0.76], [BASE, 0.72], [BASE, 0.1]], 40)
    engine.add('metal', [floor, ...around(block(0.09, 0.2, 0.1, 0.02).translate(0, 0.62, BASE + 0.03), 12, Math.PI / 12)], { color: TONE.graphite })
    for (const { x, y } of NOZZLES) addBell(engine, x, y)
    engine.add('metal', turned([[BASE, 0.17], [BASE + 0.2, 0.15], [BASE + 0.42, 0.06], [BASE + 0.5, 0.01]], 18), { color: TONE.titanium })
  },
  joint: 3.55,
  girth: 0.8,
  swing: 0.07,
  mouths: NOZZLES.map(({ x, y }) => ({ x, y, z: BASE + 0.6, radius: 0.28 })),
  flame: flameOf(new Color('#7f9cff'), 1.9, 0.22),
}

function addBell(engine: HullBox, x: number, y: number): void {
  const place = (parts: BufferGeometry[]) => parts.map((part) => part.translate(x, y, BASE))
  const bell = turned([[0, 0.15], [0.1, 0.19], [0.35, 0.265], [0.7, 0.325], [1, 0.35], [1.01, 0.335], [0.7, 0.3], [0.4, 0.245], [0.38, 0.02]], 28)
  const heat = [[0, '#8d8a84'], [0.45, '#b39a76'], [0.75, '#96748c'], [1, '#5a6ca2']] as const
  engine.add('metal', place([tintAlong(bell, heat)]))
  const hoops = [[0.18, 0.225], [0.4, 0.285], [0.62, 0.322]].map(([z, radius]) =>
    hoop([[z, radius - 0.015], [z, radius + 0.012], [z + 0.05, radius + 0.018], [z + 0.05, radius - 0.01]], 28),
  )
  engine.add('metal', place(hoops), { color: TONE.gunmetal })
  engine.add('glow', place([new CircleGeometry(0.235, 28).translate(0, 0, 0.4)]))
  const hose = pipe([new Vector3(0.12, 0.1, -0.05), new Vector3(0.24, 0.16, 0.08), new Vector3(0.25, 0.14, 0.3)], 0.022)
  engine.add('metal', place(around(hose, 4, Math.PI / 6)), { color: TONE.copper })
}
