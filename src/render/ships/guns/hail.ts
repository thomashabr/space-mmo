import { Vector3 } from 'three'
import { block, gunBarrel, piston } from '../kit/parts.ts'
import { TONE } from '../kit/tones.ts'
import type { GunBuilder } from './index.ts'

/** Hail, the cannon from the factory: long, thin and full of cooling fins. */
export const hail: GunBuilder = (gun, muzzle) => {
  gun.add('metal', gunBarrel(2.1, 0.06, 7).map((part) => part.translate(0, 0, muzzle)), { color: TONE.steel })
  gun.add('metal', [
    block(0.3, 0.3, 1.9, 0.06, 0.75).translate(0, -0.02, muzzle + 3),
    block(0.2, 0.36, 0.7, 0.04).translate(0, 0.06, muzzle + 3.7),
    block(0.36, 0.14, 0.5, 0.03).translate(0, -0.06, muzzle + 2.7),
  ], { color: TONE.gunmetal })
  const { sleeve, rod } = piston(new Vector3(0.2, -0.05, muzzle + 4), new Vector3(0.2, 0.12, muzzle + 2.7), 0.04)
  gun.add('metal', sleeve, { color: TONE.graphite })
  gun.add('metal', rod, { color: TONE.steel })
}
