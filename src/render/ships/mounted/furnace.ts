import { TorusGeometry } from 'three'
import { DARK_STONE, STONE } from '../../structures/ancients.ts'
import { heatAlong } from '../../structures/firebird/heat.ts'
import type { Assembly } from '../kit/assembly.ts'
import { around, block, turned } from '../kit/parts.ts'
import { TONE } from '../kit/tones.ts'
import type { MountedLayer } from './index.ts'
import { createCore } from './heart.ts'

const ring = (radius: number, thickness: number) =>
  turned([[-thickness, radius - 1], [-thickness, radius + 1.4], [thickness, radius + 1.4], [thickness, radius - 1], [-thickness, radius - 1]], 48)

/** The heart of the Firebird: a tame star between three rings of stone. */
export function buildFurnace(part: Assembly<MountedLayer>): void {
  const core = createCore(15.5)
  const heat = core.getAttribute('color')
  let index = 0
  part.add('glow', heatAlong(core, () => 0.42 + heat.getX(index++) * 0.6))

  for (const [i, turn] of [0.5, -0.5, Math.PI / 2].entries()) {
    part.add('paint', ring(19.6 + i * 1.1, 1.9 - i * 0.3).rotateY(turn), { color: i === 2 ? DARK_STONE : STONE })
  }
  part.add('metal', new TorusGeometry(23.6, 0.9, 8, 56), { color: TONE.titanium })
  part.add('metal', around(block(3, 3, 6, 0.5).translate(0, 23.4, 0), 8), { color: TONE.gunmetal })
}
