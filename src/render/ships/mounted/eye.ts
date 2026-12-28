import { BufferAttribute, type BufferGeometry, MathUtils, RingGeometry, Vector3 } from 'three'
import { DARK_STONE, STONE } from '../../structures/ancients.ts'
import { fireAt } from '../../structures/firebird/heat.ts'
import { evenly } from '../kit/cladding.ts'
import type { Assembly } from '../kit/assembly.ts'
import { block, turned } from '../kit/parts.ts'
import { cutPlate } from '../kit/plate.ts'
import { bodySkin } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'
import type { MountedLayer } from './index.ts'

const RADIUS = 17
const LIDS = 8

const ball = bodySkin((z) => {
  const radius = Math.sqrt(Math.max(RADIUS * RADIUS - z * z, 0.05))
  return { x: 0, y: 0, width: radius, top: radius, bottom: radius, edge: 1 }
})

/** An eye on a feather of the Firebird. It looks towards -Z and shoots wherever it looks. */
export function buildEye(part: Assembly<MountedLayer>): void {
  // A bowl with the iris at its bottom, so the eye still seems to look at whoever stands aside.
  part.add('metal', turned([[14, 6], [13, 10], [4, 14.6], [-6, 14.2], [-11, 11.6], [-9.4, 10.6], [-7, 9.8], [-6.4, 2]], 36), { color: TONE.soot })
  part.add('glow', createIris(10.6).rotateY(Math.PI).translate(0, 0, -6.9))
  // The pupil is a slit, like that of a snake.
  part.add('metal', turned([[-7.2, 0.4], [-7.6, 1.5], [-8.4, 1.4], [-8.8, 0.3]], 4).scale(0.95, 5.2, 1), { color: TONE.soot })

  const plate = { lift: 0.6, depth: 1.8, gap: 0.24, bevel: 0.3, cut: 0, worn: 0.8, step: 5 }
  const half = 180 / LIDS
  for (const [i, middle] of evenly(90, 450, LIDS).slice(0, LIDS).entries()) {
    const color = i % 2 ? DARK_STONE : STONE
    part.add('paint', cutPlate(ball, [[-12.4, middle], [-6, middle - half], [1.5, middle - half], [1.5, middle + half], [-6, middle + half]], plate), { color })
    part.add('paint', cutPlate(ball, [[2.4, middle - half], [12, middle - half], [12, middle + half], [2.4, middle + half]], plate), { color: DARK_STONE })
    const lash = block(1.6, 7, 2.2, 0.4, 0.3).rotateX(-0.9).translate(0, 17.6, -5).rotateZ(MathUtils.degToRad(middle - 90 + half))
    part.add('metal', lash, { color: TONE.titanium })
  }
}

/** Fibers of fire around the pupil. */
function createIris(radius: number): BufferGeometry {
  const iris = new RingGeometry(0.2, radius, 72, 10)
  const position = iris.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  const point = new Vector3()
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i)
    const out = point.length() / radius
    const angle = Math.atan2(point.y, point.x)
    const fiber = 0.5 + 0.5 * Math.sin(angle * 23 + Math.sin(angle * 7) * 2)
    fireAt(MathUtils.clamp(1.08 - out * 0.5 - fiber * 0.24 * out - MathUtils.smoothstep(out, 0.86, 1) * 0.3, 0, 1)).toArray(colors, i * 3)
  }
  return iris.setAttribute('color', new BufferAttribute(colors, 3))
}
