import { around, block, pipe, turned } from '../kit/parts.ts'
import { patch } from '../kit/outline.ts'
import { TONE } from '../kit/tones.ts'
import type { GunBuilder } from './index.ts'
import { clampRing, cutFairing, point } from './parts.ts'

const BARRELS = 6

const jacket = () => ({ x: 0, y: 0, width: 0.3, top: 0.3, bottom: 0.3, edge: 0.8 })

/** Cloudburst: a bundle of short barrels in front of a fat drum of shells. */
export const cloudburst: GunBuilder = (gun, muzzle) => {
  const barrel = turned([[0.5, 0.01], [0.5, 0.045], [0, 0.05], [0, 0.084], [0.16, 0.084], [0.19, 0.064], [1.5, 0.064]], 12).translate(0, 0.165, muzzle)
  gun.add('metal', around(barrel, BARRELS, Math.PI / BARRELS), { color: TONE.steel })
  gun.add('metal', turned([[0.1, 0.02], [0.2, 0.07], [1.5, 0.07]], 12).translate(0, 0, muzzle), { color: TONE.gunmetal })
  gun.add('metal', [clampRing(muzzle + 0.34, 0.285, 0.12), clampRing(muzzle + 0.86, 0.3, 0.1)], { color: TONE.gunmetal })

  // The drum hangs a little lower, so that the roof of the turret closes over it.
  const cell = turned([[-0.44, 0.03], [-0.42, 0.1], [0.42, 0.1], [0.44, 0.03]], 12).translate(0, 0.27, 0)
  const drum = [
    turned([[-0.5, 0.1], [-0.5, 0.31], [-0.44, 0.33], [-0.44, 0.24], [0.44, 0.24], [0.44, 0.33], [0.5, 0.31], [0.5, 0.1]], 28),
    clampRing(-0.05, 0.345, 0.1),
  ]
  gun.add('metal', around(cell, 8).map((part) => part.translate(0, -0.05, -0.5)), { color: TONE.titanium })
  gun.add('metal', drum.map((part) => part.translate(0, -0.05, -0.5)), { color: TONE.graphite })
  gun.add('metal', [
    block(0.34, 0.34, 0.9, 0.06, 0.7).translate(0, 0, 0.42),
    block(0.12, 0.12, 0.5, 0.02).translate(0.2, 0.02, 0.4),
  ], { color: TONE.gunmetal })
  // Belt of shells from the magazine into the drum
  const belt = pipe([point(0.24, 0.33, 0.95), point(0.36, 0.22, 0.6), point(0.38, 0.06, 0.15), point(0.3, 0, -0.15)], 0.075, 8)
  gun.add('metal', belt, { color: TONE.hose })

  gun.add('paint', cutFairing(jacket, [patch(muzzle + 0.98, muzzle + 1.5, 24, 156), patch(muzzle + 0.98, muzzle + 1.5, -156, -24)]))
}
