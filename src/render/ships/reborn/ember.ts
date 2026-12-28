import { MathUtils } from 'three'
import { CHARRED_STONE, SOOTY_STONE } from '../../structures/ancients.ts'
import { heatAlong } from '../../structures/firebird/heat.ts'
import { createSection, type Section } from '../../structures/structure.ts'
import { block } from '../kit/parts.ts'
import { TONE } from '../kit/tones.ts'
import { createCore } from '../mounted/heart.ts'

const SHARDS = 7

/** A spark that wants back into the fire, wrapped in splinters of the old body. */
export function buildEmber(): Section {
  const ember = createSection()
  const core = createCore(4.4)
  const crust = core.getAttribute('color')
  let index = 0
  ember.add('glow', heatAlong(core, () => 0.4 + crust.getX(index++) * 0.6))
  for (let i = 0; i < SHARDS; i++) {
    // Evenly scattered over a ball
    const tilt = Math.acos(1 - (2 * (i + 0.5)) / SHARDS)
    const turn = i * Math.PI * (3 - Math.sqrt(5))
    const shard = block(2.6, 1.1, MathUtils.lerp(6, 10, (i * 0.618) % 1), 0.26, 0.24).rotateY(0.5 - (i % 3) * 0.4)
    ember.add('paint', shard.translate(0, 6.1, 0).rotateX(tilt).rotateZ(turn), { color: i % 3 ? CHARRED_STONE : SOOTY_STONE })
    ember.add('metal', block(1, 1.4, 2, 0.2).translate(0, 5, 0).rotateX(tilt).rotateZ(turn), { color: TONE.titanium })
  }
  return ember
}
