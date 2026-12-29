import { ADDENDUM, DEDENDUM, girthOfWheel, pitchOf } from '../../../sim/flotsam/wheels.ts'
import type { HullBox } from '../../ships/hulls/fittings.ts'
import { around, block, hoop, turned } from '../../ships/kit/parts.ts'
import { SWATCH } from '../../ships/kit/plating.ts'
import { TONE } from '../../ships/kit/tones.ts'
import { createBuilding } from '../../structures/building.ts'

/** Width of a tooth at its root, so that it just fits between two others half way up. */
const ROOT = 4.8
const THICK = 6.4

/** A wheel out of the clock that Metronome is named after, in meters. It turns around Z and has a tooth at +X. */
export function buildWheel(teeth: number): HullBox {
  const wheel = createBuilding()
  const rim = pitchOf(teeth) - DEDENDUM
  const inner = rim - 3.4 - teeth * 0.05
  const depth = ADDENDUM + DEDENDUM + 0.5
  const tooth = block(ROOT, THICK, depth, 0.24, 0.58).rotateX(-Math.PI / 2).translate(0, rim - 0.5 + depth / 2, 0)
  wheel.add('paint', around(tooth, teeth, -Math.PI / 2), { swatch: SWATCH.main })
  wheel.add('paint', hoop([[-THICK / 2, inner], [-THICK / 2, rim], [THICK / 2, rim], [THICK / 2, inner]], Math.max(36, teeth * 2)), { swatch: SWATCH.main })
  wheel.add('paint', hoop([[-THICK / 2 - 0.5, inner + 0.5], [-THICK / 2 - 0.5, inner + 1.7], [THICK / 2 + 0.5, inner + 1.7], [THICK / 2 + 0.5, inner + 0.5]], 48), { swatch: SWATCH.second })
  const hub = 3.4 + teeth * 0.07
  const spokes = teeth > 20 ? 6 : teeth > 14 ? 5 : 4
  if (inner > hub + 2) {
    const length = inner - hub + 1.4
    const spoke = block(2.1 + teeth * 0.03, 3, length, 0.3, 0.74).rotateX(-Math.PI / 2).translate(0, hub - 0.7 + length / 2, 0)
    wheel.add('paint', around(spoke, spokes), { swatch: SWATCH.main })
    wheel.add('paint', around(block(0.7, 4, length * 0.72, 0.14).rotateX(-Math.PI / 2).translate(0, hub + length * 0.42, 0), spokes), { swatch: SWATCH.second })
  }
  wheel.add('paint', turned([[-4.4, 1.6], [-4.4, hub - 0.5], [-3.9, hub], [3.9, hub], [4.4, hub - 0.5], [4.4, 1.6]], 32), { swatch: SWATCH.main })
  wheel.add('metal', turned([[-9, 0.8], [-8.7, 1.5], [-6.2, 1.5], [-6, 1.9], [6, 1.9], [6.2, 1.5], [8.7, 1.5], [9, 0.8]], 18), { color: TONE.steel })
  wheel.add('metal', around(turned([[-4.8, 0.34], [-4.6, 0.52], [4.6, 0.52], [4.8, 0.34]], 6).translate(0, hub - 1.1, 0), 6), { color: TONE.gunmetal })
  // Jewels, as in every good watch.
  wheel.add('glow', [-1, 1].map((side) => turned([[side * 9.02, 0.1], [side * 8.9, 0.72], [side * 8.6, 0.72]], 12)), { color: '#a9c8ff' })
  return wheel
}

/** The farthest corner of a wheel is the tip of a tooth, but tips are flat, so their corners reach a little farther. */
export const wheelReach = (teeth: number): number => girthOfWheel(teeth)
