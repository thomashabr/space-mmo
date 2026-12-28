import { BufferAttribute, type BufferGeometry, IcosahedronGeometry, TorusGeometry, Vector3 } from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import type { Assembly } from '../kit/assembly.ts'
import { around, block, pipe, turned } from '../kit/parts.ts'
import { cutPlate } from '../kit/plate.ts'
import { bodySkin } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'
import { PIRATE_PAINT } from '../pirate-paint.ts'
import type { MountedLayer } from './index.ts'

const CLAWS = 6
const RADIUS = 14.5

const cage = bodySkin((z) => {
  const radius = Math.sqrt(Math.max(RADIUS * RADIUS - z * z, 0.05))
  return { x: 0, y: 0, width: radius, top: radius, bottom: radius, edge: 1 }
})

/** A captured piece of a star. Steel claws hold it, thick arteries carry its heat away. */
export function buildHeart(part: Assembly<MountedLayer>): void {
  const { bone, rust, charcoal } = PIRATE_PAINT
  part.add('glow', createCore(10.4))

  const style = { lift: 0, depth: 1.3, gap: 0, bevel: 0.22, cut: 0, worn: 0.8, step: 2.4 }
  const claw = (from: number, to: number, start: number, end: number) =>
    cutPlate(cage, [[from, 90 - start], [from, 90 + start], [to, 90 + end], [to, 90 - end]], style)
  for (const side of [1, -1]) {
    part.add('paint', claw(side * 13.2, side * 6, 26, 13), { ...charcoal, copies: CLAWS })
    part.add('paint', claw(side * 5.6, side * 1.1, 12.5, 5), { ...(side > 0 ? bone : rust), copies: CLAWS })
  }
  part.add('metal', turned([[-15.6, 3], [-15.6, 5.8], [-13.4, 7.4], [-12.6, 5]], 24), { color: TONE.gunmetal })
  part.add('metal', turned([[12.6, 5], [13.4, 7.4], [15.6, 5.8], [15.6, 3]], 24), { color: TONE.gunmetal })
  part.add('metal', new TorusGeometry(12.2, 0.7, 8, 48), { color: TONE.graphite })
  part.add('metal', around(block(1.6, 1.2, 2.4, 0.2).translate(0, 12.6, 0), CLAWS, Math.PI / CLAWS), { color: TONE.steel })

  // Arteries run up into the spine of the giant.
  for (const [x, z] of [[6, 9], [7.5, -8]] as const) {
    const artery = pipe([new Vector3(x * 0.8, 9.5, z), new Vector3(x * 1.5, 16, z * 1.4), new Vector3(x * 1.2, 24, z * 1.9), new Vector3(x * 0.5, 34, z * 2)], 1.5, 10)
    part.add('metal', artery, { color: TONE.copper, mirrored: true })
  }
}

/** Bright cracks between darker crusts. */
export function createCore(radius: number): BufferGeometry {
  const noise = new ImprovedNoise()
  const geometry = new IcosahedronGeometry(radius, 9)
  const position = geometry.getAttribute('position')
  const heat = new Float32Array(position.count * 3)
  const p = new Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).normalize()
    const crust = Math.abs(noise.noise(p.x * 2.4, p.y * 2.4, p.z * 2.4)) + Math.abs(noise.noise(p.x * 5.2, p.y * 5.2 + 9, p.z * 5.2)) * 0.5
    heat.fill(0.16 + 1.1 * Math.exp(-crust * 9), i * 3, i * 3 + 3)
    p.multiplyScalar(radius * (1 + crust * 0.16))
    position.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return geometry.setAttribute('color', new BufferAttribute(heat, 3))
}
