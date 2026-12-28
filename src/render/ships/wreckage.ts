import { type BufferGeometry, Vector3 } from 'three'
import { Assembly } from './kit/assembly.ts'
import { beam, block, pipe } from './kit/parts.ts'
import { cutPlate } from './kit/plate.ts'
import { bodySkin, type Spot } from './kit/skin.ts'
import { TONE } from './kit/tones.ts'

/** What remains of a ship: torn armor and the bones it was bolted to. Both about a meter long, around the origin. */
export interface Wreckage {
  /** White, so that every piece can take the color of the ship it came from. */
  armor: BufferGeometry
  frame: BufferGeometry
}

const CURVE = 1.1
const shell = bodySkin(() => ({ x: 0, y: -CURVE, width: CURVE, top: CURVE, bottom: CURVE, edge: 1 }))

const TORN: Spot[] = [
  [-0.5, 68], [-0.22, 61], [0.05, 70], [0.48, 62], [0.4, 84], [0.56, 101], [0.28, 119], [-0.08, 110], [-0.42, 120], [-0.54, 95],
]

export function createWreckage(): Wreckage {
  const scrap = new Assembly<'armor' | 'frame'>()
  scrap.add('armor', cutPlate(shell, TORN, { lift: 0, depth: 0.09, gap: 0, bevel: 0.02, worn: 0.16, step: 0.3 }))
  scrap.add('frame', [
    beam(new Vector3(-0.3, 0, -0.55), new Vector3(0.22, 0.08, 0.5), 0.12, 0.16),
    beam(new Vector3(0.34, -0.06, -0.4), new Vector3(-0.2, 0.02, 0.36), 0.09, 0.09),
    block(0.34, 0.26, 0.4, 0.04).translate(0.04, 0.08, 0.02),
  ], { color: TONE.gunmetal })
  scrap.add('frame', pipe([new Vector3(-0.3, 0.1, -0.4), new Vector3(0, 0.24, -0.1), new Vector3(0.1, 0.1, 0.6)], 0.035), { color: TONE.copper })
  return { armor: scrap.take('armor'), frame: scrap.take('frame') }
}
