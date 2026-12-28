import { around, block, piston, turned } from '../kit/parts.ts'
import { patch } from '../kit/outline.ts'
import { TONE } from '../kit/tones.ts'
import type { GunBuilder } from './index.ts'
import { clampRing, cutFairing, point } from './parts.ts'

/** The shield in front of the breech is the widest part, like the brow of a bull. */
const shield = (z: number) => {
  const size = 0.34 - Math.max(0, -0.55 - z) * 0.24
  return { x: 0, y: -0.02, width: size, top: size * 0.9, bottom: size, edge: 0.5 }
}

/** Thunder: a single huge barrel that slides back with every shell. */
export const thunder: GunBuilder = (gun, muzzle) => {
  const barrel = turned(
    [
      [0.7, 0.02], [0.7, 0.125], [0, 0.14], [0, 0.23], [0.03, 0.25], [0.13, 0.25], [0.15, 0.185], [0.23, 0.185], [0.25, 0.25], [0.36, 0.25],
      [0.38, 0.185], [0.46, 0.185], [0.48, 0.25], [0.6, 0.25], [0.68, 0.16], [1.45, 0.165], [1.5, 0.2], [2.4, 0.21],
    ],
    20,
  )
  gun.add('metal', barrel.translate(0, 0, muzzle), { color: TONE.steel })
  // Slots of the brake let the blast out to the sides.
  const cheeks = [0.08, 0.3, 0.54].flatMap((z) => [-1, 1].map((side) => block(0.06, 0.2, 0.09, 0.015).translate(side * 0.25, 0, muzzle + z)))
  gun.add('metal', cheeks, { color: TONE.gunmetal })
  const jacket = around(block(0.05, 0.035, 0.7, 0.01).translate(0, 0.19, muzzle + 1.08), 10)
  gun.add('metal', [...jacket, clampRing(muzzle + 0.74, 0.215, 0.07, 0.15), clampRing(muzzle + 1.36, 0.215, 0.07, 0.15)], { color: TONE.graphite })

  for (const side of [-1, 1]) {
    const { sleeve, rod } = piston(point(side * 0.29, -0.12, 0.1), point(side * 0.24, -0.1, muzzle + 1.42), 0.062)
    gun.add('metal', sleeve, { color: TONE.gunmetal })
    gun.add('metal', rod, { color: TONE.steel })
  }
  gun.add('metal', [
    block(0.44, 0.44, 1.5, 0.05).translate(0, -0.03, 0.15),
    block(0.52, 0.2, 0.42, 0.04).translate(0, 0.02, 0.98),
    block(0.3, 0.3, 0.3, 0.04, 0.8).translate(0, -0.04, 1.16),
  ], { color: TONE.graphite })
  // Three shells wait in an open tray on the outer side.
  const shell = turned([[-0.36, 0.01], [-0.28, 0.05], [-0.12, 0.085], [0.18, 0.085], [0.2, 0.095], [0.23, 0.095]], 14)
  const shells = [0.1, -0.09, -0.28].map((y) => shell.clone().translate(0.31, y, 0.34))
  gun.add('metal', shells, { color: TONE.copper })
  gun.add('metal', block(0.05, 0.62, 0.08, 0.015).translate(0.4, -0.09, 0.22), { color: TONE.steel })

  gun.add('paint', cutFairing(shield, [
    patch(-1.32, -0.62, 38, 142), patch(-1.32, -0.62, -142, -38), patch(-1.2, -0.62, -34, 34), patch(-1.2, -0.62, 146, 214),
    patch(-0.6, -0.1, 30, 150),
  ]))
}
