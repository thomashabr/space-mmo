import { MathUtils } from 'three'
import { around, block, pipe, turned } from '../kit/parts.ts'
import { patch } from '../kit/outline.ts'
import { TONE } from '../kit/tones.ts'
import type { GunBuilder } from './index.ts'
import { clampRing, cutFairing, point } from './parts.ts'

/** Where the rails end and the capacitors begin. */
const BREECH = -0.75

/** Lightning: two long rails with current jumping between them. */
export const lightning: GunBuilder = (gun, muzzle) => {
  const length = BREECH - muzzle
  const middle = (BREECH + muzzle) / 2
  // Narrower towards the muzzle, so the rails seem to run into the distance.
  const rail = block(0.085, 0.24, length, 0.02, 0.62).rotateY(Math.PI)
  gun.add('metal', [-1, 1].map((side) => rail.clone().rotateY(side * 0.004).translate(side * 0.115, 0, middle)), { color: TONE.steel })
  const tip = block(0.07, 0.13, 0.34, 0.012, 0.35).rotateY(Math.PI)
  gun.add('metal', [-1, 1].map((side) => tip.clone().rotateY(side * 0.16).translate(side * 0.135, 0, muzzle - 0.1)), { color: TONE.titanium })
  gun.add('glow', block(0.026, 0.05, length - 0.1, 0.008).translate(0, 0, middle + 0.05))

  const count = 9
  const brackets = Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count
    const z = MathUtils.lerp(muzzle + 0.12, BREECH, t)
    const height = 0.1 + t * 0.045
    return [-1, 1].map((side) => block(0.36, 0.04, 0.11, 0.014).translate(0, side * height, z))
  })
  gun.add('metal', brackets.flat(), { color: TONE.graphite })
  const clasps = brackets.flatMap((_, i) => {
    const z = MathUtils.lerp(muzzle + 0.12, BREECH, (i + 0.5) / count)
    return [-1, 1].map((side) => block(0.045, 0.24 + i * 0.008, 0.07, 0.012).translate(side * 0.19, 0, z))
  })
  gun.add('metal', clasps, { color: TONE.copper })

  // Capacitors
  const cell = turned([[-0.72, 0.03], [-0.7, 0.115], [-0.5, 0.115], [-0.49, 0.135], [-0.41, 0.135], [-0.4, 0.115], [0.4, 0.115], [0.41, 0.135], [0.49, 0.135], [0.5, 0.115], [0.7, 0.115], [0.74, 0.05]], 18)
  gun.add('metal', around(cell.translate(0, 0.17, 0.12), 3, Math.PI).map((part) => part.translate(0, -0.03, 0)), { color: TONE.titanium })
  gun.add('metal', [clampRing(BREECH, 0.27, 0.12), clampRing(0.02, 0.29, 0.1), clampRing(0.8, 0.27, 0.1)], { color: TONE.gunmetal })
  gun.add('glow', [-1, 1].map((side) => block(0.02, 0.045, 0.5, 0.006).translate(side * 0.2, 0.09, 0.1)))
  const cables = [-1, 1].flatMap((side) => [
    pipe([point(side * 0.12, 0.13, muzzle + length * 0.45), point(side * 0.23, 0.17, muzzle + length * 0.66), point(side * 0.2, 0.19, BREECH - 0.2), point(side * 0.17, 0.12, BREECH + 0.2)], 0.024),
    pipe([point(side * 0.16, -0.13, muzzle + length * 0.6), point(side * 0.24, -0.2, muzzle + length * 0.8), point(side * 0.15, -0.2, BREECH + 0.2)], 0.024),
  ])
  gun.add('metal', cables, { color: TONE.hose })

  const section = (z: number) => {
    const size = MathUtils.mapLinear(z, muzzle + length * 0.62, BREECH, 0.2, 0.29)
    return { x: 0, y: 0, width: size, top: size, bottom: size, edge: 0.6 }
  }
  gun.add('paint', cutFairing(section, [
    patch(muzzle + length * 0.72, BREECH - 0.06, 32, 148),
    patch(muzzle + length * 0.78, BREECH - 0.06, -148, -32),
  ]))
}
