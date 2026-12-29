import { type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three'
import { CUTTER, hornAt, hornRadiusAt, NECK, NOSE_RING } from '../../sim/landmarks/drill.ts'
import type { CastFinish } from '../flotsam/cast.ts'
import { at } from '../ships/hulls/fittings.ts'
import { createDice } from '../ships/kit/dice.ts'
import { loft } from '../ships/kit/loft.ts'
import { around, block, hoop, piston, turned } from '../ships/kit/parts.ts'
import type { Chore } from './building.ts'
import { rounded, sweep } from './sweep.ts'

// The parts of the Bull that had to be stronger than a planet. They were forged in one
// piece each. The rest of the machine is in bull.ts, its solid parts in src/sim/landmarks.

export const STEEL_LOOK: CastFinish = {
  colors: ['#ffffff', '#99948d', '#d6a548', '#2f2a28'],
  patina: '#6b3a22',
  age: 0.42,
  metalness: 1,
  roughness: 0.42,
  shine: 3.4,
  dents: 2.6,
  scale: 10,
}
const STEEL = { swatch: 1 }
const BRASS = { swatch: 2 }
const SOOT = { swatch: 3 }

export const HORN_LOOK: CastFinish = {
  colors: ['#ffffff', '#cdb285', '#eedfba', '#2a201a'],
  patina: '#4c3a2a',
  age: 0.34,
  metalness: 0,
  roughness: 0.42,
  shine: 2.2,
  dents: 1.4,
  scale: 10,
}

const FROM = CUTTER[0][0]
const TO = CUTTER[CUTTER.length - 1][0]
/** The cone is a little slimmer than the rules say, because its teeth reach beyond it. */
const SUNK = 0.88
const ARMS = 6
const TEETH = 27
/** Rings that turn against each other meet at these places. */
const JOINTS = [-905, -735] as const

/** Radius of the cone, `z` meters along the axis of the machine. */
function coneAt(z: number): number {
  const next = Math.max(1, CUTTER.findIndex(([place]) => place >= z))
  const [[from, thin], [to, thick]] = [CUTTER[next - 1], CUTTER[next]]
  return MathUtils.mapLinear(z, from, to, thin, thick) * SUNK
}

/** How far the arms have wound around the cone, in radians. */
const windingAt = (z: number): number => ((z - FROM) / (TO - FROM)) ** 0.8 * Math.PI * 1.7

const addNoseRing: Chore = (cutter) => {
  const { y, z, radius, thickness } = NOSE_RING
  cutter.add('paint', hoop(Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2
    return [Math.sin(angle) * thickness, radius + Math.cos(angle) * thickness] as const
  }), 48).translate(0, y, z), BRASS)
}

/** Between the arms run deep channels, for whatever used to be the inside of a planet. */
const addCone: Chore = (cutter) => {
  const rows = 64
  const sides = ARMS * 16
  cutter.add('paint', loft(Array.from({ length: rows + 1 }, (_, row) => {
    const z = MathUtils.lerp(FROM, TO, row / rows)
    const joint = JOINTS.some((place) => Math.abs(z - place) < 9) ? 0.86 : 1
    return Array.from({ length: sides }, (__, i) => {
      const angle = (i / sides) * Math.PI * 2
      const channel = 0.5 - 0.5 * Math.cos((angle - windingAt(z)) * ARMS)
      const radius = coneAt(z) * joint * (1 - 0.17 * channel ** 1.6)
      return at(Math.cos(angle) * radius, Math.sin(angle) * radius, z)
    })
  })), STEEL)
  cutter.add('paint', turned([[FROM - 44, 1.5], [FROM - 14, 12], [FROM + 4, 21], [FROM + 26, 23], [FROM + 34, 16]], 12), STEEL)
}

/** A pick in its socket, pointing up along Y and one meter tall. */
const PICK = [[-0.1, 0.24], [0.16, 0.31], [0.2, 0.22], [0.5, 0.2], [0.78, 0.12], [1, 0.015]] as const
const STUMP = [[-0.1, 0.24], [0.16, 0.31], [0.2, 0.22], [0.36, 0.2], [0.42, 0.13]] as const

const addTeeth: Chore = (cutter) => {
  const dice = createDice(1311)
  const [whole, broken] = [PICK, STUMP].map((rows) => turned(rows, 9).rotateX(-Math.PI / 2))
  for (let arm = 0; arm < ARMS; arm++) {
    for (let i = 0; i < TEETH; i++) {
      const share = (i + 0.7) / TEETH
      const z = MathUtils.lerp(FROM + 18, TO - 12, share ** 0.94)
      const angle = (arm / ARMS) * Math.PI * 2 + windingAt(z)
      const [radius, slope] = [coneAt(z), (coneAt(z + 6) - coneAt(z - 6)) / 12]
      const out = at(Math.cos(angle), Math.sin(angle), -slope).normalize()
      const turning = at(-Math.sin(angle), Math.cos(angle), 0)
      const up = out.clone().addScaledVector(turning, 0.55).add(at(0, 0, -0.25)).normalize()
      const side = new Vector3().crossVectors(up, turning).normalize()
      const size = MathUtils.lerp(20, 74, share) * (0.86 + dice() * 0.24)
      const place = new Matrix4().makeBasis(side, up, new Vector3().crossVectors(side, up)).setPosition(at(Math.cos(angle) * radius * 0.97, Math.sin(angle) * radius * 0.97, z))
      const tooth = (dice() < 0.13 ? broken : whole).clone().scale(size, size, size).applyMatrix4(place)
      cutter.add('paint', tooth, STEEL)
    }
  }
}

/** The bearing that the whole cutter turned in, with the ring gear that drove it. */
const addNeck: Chore = (cutter) => {
  const { from, to, radius } = NECK
  cutter.add('paint', turned([[from - 4, radius * 0.6], [from - 4, radius + 26], [from + 6, radius + 34], [from + 18, radius + 34], [from + 26, radius + 8], [from + 52, radius], [to - 34, radius], [to - 26, radius + 20], [to + 6, radius + 20], [to + 6, radius * 0.6]], 72), SOOT)
  cutter.add('paint', around(block(13, 24, 20, 2.4, 0.8).rotateY(Math.PI / 2).translate(0, radius + 40, from + 11), 60), STEEL)
  cutter.add('paint', around(turned([[-9, 7], [0, 9], [6, 9], [9, 5]], 6).translate(0, radius + 10, to - 28).rotateZ(0.05), 32), STEEL)
  const rods: BufferGeometry[] = []
  const sleeves: BufferGeometry[] = []
  for (let i = 0; i < 12; i++) {
    const angle = ((i + 0.5) / 12) * Math.PI * 2
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const { sleeve, rod } = piston(at(cos * (radius + 14), sin * (radius + 14), to - 30), at(cos * (radius + 22), sin * (radius + 22), from + 20), 13)
    sleeves.push(sleeve)
    rods.push(rod)
  }
  cutter.add('paint', sleeves, SOOT).add('paint', rods, STEEL)
}

/** Rings of growth crowd at the root like on any other bull. */
const ridges = (t: number): number => 1 + 0.045 * Math.sin(t * 84) * (1 - MathUtils.smoothstep(t, 0.1, 0.62))

const addHorns: Chore = (horns) => {
  horns.add('paint', sweep({
    way: (t) => {
      const { x, y, z } = hornAt(t)
      return at(x, y, z)
    },
    girth: (t) => {
      const radius = hornRadiusAt(t) * ridges(t) * (t > 0.5 ? rounded(t, 0.2) : 1)
      return [radius, radius]
    },
    rows: 76,
    sides: 22,
  }), { swatch: 1, mirrored: true })
}

export const CUTTER_PARTS: readonly Chore[] = [addCone, addTeeth, addNeck, addNoseRing]
export const HORNS: readonly Chore[] = [addHorns]
