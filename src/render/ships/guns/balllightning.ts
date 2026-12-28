import { type BufferGeometry, IcosahedronGeometry, MathUtils, Vector3 } from 'three'
import { curvedBone } from '../../structures/parts.ts'
import { patch } from '../kit/outline.ts'
import { around, block, hoop, pipe, turned } from '../kit/parts.ts'
import { TONE } from '../kit/tones.ts'
import type { GunBuilder } from './index.ts'
import { clampRing, cutFairing, point } from './parts.ts'

const CLAWS = 5
const COILS = 9
/** Where the coil begins behind the claws, and where it disappears in the housing. */
const COIL = [-2.5, -0.62] as const
const housingAt = () => ({ x: 0, y: 0, width: 0.31, top: 0.31, bottom: 0.31, edge: 0.75 })

/** Ball lightning: the talons of the Firebird hold a small sun until they are told to let go. */
export const balllightning: GunBuilder = (gun, muzzle) => {
  const middle = muzzle + 0.3
  gun.add('glow', new IcosahedronGeometry(0.13, 3).translate(0, 0, middle))
  gun.add('glow', createSparks(0.225).map((spark) => spark.translate(0, 0, middle)), { color: '#8d6dff' })

  const claw = (radius: number, reach: readonly [number, number], thickness: number, width: number) =>
    curvedBone(new Vector3(0, -radius * 0.36, 0), radius, reach[0], reach[1], thickness, width).rotateY(Math.PI / 2).translate(0, 0, middle)
  gun.add('metal', around(claw(0.6, [150, 34], 0.13, 0.17), CLAWS, Math.PI / 2), { color: TONE.titanium })
  gun.add('metal', around(claw(0.52, [150, 82], 0.07, 0.1), CLAWS, Math.PI / 2 + Math.PI / CLAWS), { color: TONE.gunmetal })
  const wrist = turned([[-2.68, 0.08], [-2.66, 0.2], [-2.58, 0.27], [-2.5, 0.27], [-2.44, 0.2], [-2.42, 0.08]], 20)
  gun.add('metal', [wrist, ...around(block(0.09, 0.08, 0.2, 0.02).translate(0, 0.25, -2.55), CLAWS, 0)], { color: TONE.graphite })

  // Light runs through the coil and shows between its rings.
  gun.add('glow', turned([[COIL[0], 0.075], [COIL[1], 0.1]], 12))
  const rings = Array.from({ length: COILS }, (_, i) => {
    const share = i / (COILS - 1)
    const z = MathUtils.lerp(COIL[0] + 0.1, COIL[1] - 0.1, share)
    const radius = MathUtils.lerp(0.16, 0.26, share)
    return turned([[z - 0.055, 0.06], [z - 0.05, radius - 0.03], [z - 0.025, radius], [z + 0.025, radius], [z + 0.05, radius - 0.03], [z + 0.055, 0.06]], 22)
  })
  gun.add('metal', rings.filter((_, i) => i % 2 === 0), { color: TONE.copper })
  gun.add('metal', rings.filter((_, i) => i % 2 === 1), { color: TONE.steel })
  const spines = around(block(0.035, 0.05, COIL[1] - COIL[0], 0.01, 1.25).translate(0, 0.21, (COIL[0] + COIL[1]) / 2).rotateX(-0.028), 3, Math.PI / 6)
  gun.add('metal', spines, { color: TONE.graphite })

  // A gate the size of a wheel feeds the coil.
  const gate = hoop([[-0.62, 0.3], [-0.62, 0.38], [-0.5, 0.38], [-0.5, 0.3]], 30)
  gun.add('metal', gate, { color: TONE.titanium })
  gun.add('metal', around(block(0.1, 0.07, 0.17, 0.015).translate(0, 0.385, -0.56), 8), { color: TONE.gunmetal })
  gun.add('glow', hoop([[-0.585, 0.29], [-0.585, 0.305], [-0.535, 0.305], [-0.535, 0.29]], 30))

  gun.add('metal', turned([[-0.6, 0.08], [-0.52, 0.25], [0.7, 0.28], [1, 0.22], [1.16, 0.12], [1.18, 0.04]], 22), { color: TONE.graphite })
  gun.add('metal', [clampRing(0.62, 0.31, 0.09), clampRing(-0.28, 0.31, 0.07)], { color: TONE.steel })
  const cables = [-1, 1].map((side) =>
    pipe([point(side * 0.2, 0.12, -2.5), point(side * 0.3, 0.1, -1.7), point(side * 0.33, 0.08, -0.9), point(side * 0.24, 0.14, -0.3)], 0.024),
  )
  gun.add('metal', cables, { color: TONE.hose })

  gun.add('paint', cutFairing(housingAt, [
    [[-0.42, 60], [-0.2, 34], [0.56, 34], [0.56, 146], [-0.2, 146], [-0.42, 120]],
    ...[-90, 0, 180].map((side) => patch(-0.18, 0.56, side - 30, side + 30)),
  ]))
}

/** Lightning running over an invisible ball. Each spark follows a part of a great circle and cannot keep still. */
function createSparks(radius: number): BufferGeometry[] {
  return Array.from({ length: 9 }, (_, i) => {
    const axis = new Vector3(Math.sin(i * 2.4), Math.cos(i * 1.7), Math.sin(i * 4.1 + 1)).normalize()
    const start = new Vector3(axis.y, -axis.x, 0).setLength(radius)
    const points = Array.from({ length: 9 }, (__, k) => {
      const jitter = Math.sin(i * 7.7 + k * 5.3) * 0.16
      return start.clone().applyAxisAngle(axis, k * 0.3).addScaledVector(axis, jitter * radius).setLength(radius * (1 + Math.sin(i + k * 3.1) * 0.07))
    })
    return pipe(points, 0.008, 4)
  })
}
