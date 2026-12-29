import { CatmullRomCurve3, MathUtils, Matrix4, Vector3 } from 'three'
import type { Vec3 } from '../../sim/math.ts'
import { bladeAt, boneAt, FLIPPER, LOWER_JAW, ribAt, type RibSpec, ribs, SKULL, spineAt, UPPER_JAW, VERTEBRAE, wingAt } from '../../sim/landmarks/whale.ts'
import type { CastFinish } from '../flotsam/cast.ts'
import { at, type HullBox } from '../ships/hulls/fittings.ts'
import { createDice } from '../ships/kit/dice.ts'
import { turned } from '../ships/kit/parts.ts'
import type { Chore } from './building.ts'
import { type Girth, rounded, sweep } from './sweep.ts'

// The bones of something that was as long as a small moon is wide. Their places are
// decided in src/sim/landmarks, here they get the shape of real ones.

/** Old ivory. Weed grows wherever the light does not reach. */
export const BONE_LOOK: CastFinish = {
  colors: ['#ffffff', '#e4c088', '#f6e3b8', '#3a2f28'],
  patina: '#3d5f55',
  age: 0.2,
  metalness: 0,
  roughness: 0.62,
  shine: 1.7,
  dents: 2.4,
  scale: 9,
}
const IVORY = { swatch: 1 }
const HORN = { swatch: 3 }

const UP = at(0, 1, 0)
const BACK = at(0, 0, 1)
const vector = ({ x, y, z }: Vec3): Vector3 => at(x, y, z)

/** Calls back for the right and for the left half of the body. */
const bothSides = (build: (side: 1 | -1) => void): void => {
  build(1)
  build(-1)
}

export const WHALE: readonly Chore[] = [
  ...Array.from({ length: VERTEBRAE }, (_, i): Chore => (whale) => addVertebra(whale, i)),
  ...ribs.map((rib): Chore => (whale) => bothSides((side) => addRib(whale, rib, side))),
  (whale) => addSkull(whale),
  (whale) => bothSides((side) => addJaw(whale, side)),
  (whale) => bothSides((side) => addBaleen(whale, side)),
  (whale) => bothSides((side) => addFlipper(whale, side)),
]

/** A drum with a waist, a blade on its back and a wing on both sides. */
function addVertebra(whale: HullBox, index: number): void {
  const share = index / (VERTEBRAE - 1)
  const radius = boneAt(share)
  const middle = vector(spineAt(share))
  const ahead = vector(spineAt(Math.min(1, share + 0.01))).sub(vector(spineAt(Math.max(0, share - 0.01)))).normalize()
  const side = new Vector3().crossVectors(UP, ahead).normalize()
  const place = new Matrix4().makeBasis(side, new Vector3().crossVectors(ahead, side), ahead).setPosition(middle)
  const long = 36
  const half = long / 2
  const drum = [[-half, 0.3], [1.5 - half, 0.9], [-half * 0.74, 1], [-half * 0.34, 0.84], [0, 0.77], [half * 0.34, 0.84], [half * 0.74, 1], [half - 1.5, 0.9], [half, 0.3]] as const
  whale.add('paint', turned(drum.map(([z, wide]) => [z, wide * radius]), 20).applyMatrix4(place), IVORY)
  const put = (way: (t: number) => Vector3, girth: (t: number) => Girth, up: Vector3, rows: number, sides = 10): void => {
    whale.add('paint', sweep({ way, girth, rows, sides, up }).applyMatrix4(place), IVORY)
  }
  const height = bladeAt(share)
  if (height > 6) {
    const lean = height * (0.2 + share * 0.34)
    put((t) => at(0, radius * 0.72 + t * height, lean * t ** 1.4), (t) => [radius * 0.15 * rounded(t, 0.14), long * (0.3 + 0.16 * t) * rounded(t, 0.12)], BACK, 11)
    bothSides((way) => {
      put((t) => at(way * radius * (0.62 - 0.44 * t), radius * (0.5 + 0.86 * t), 2 - t * 3), (t) => [radius * 0.13 * rounded(t, 0.2), long * 0.27 * rounded(t, 0.2)], BACK, 7, 8)
      put((t) => at(way * radius * (0.34 + 0.1 * t), radius * (1.05 + 0.34 * t), -long * (0.1 + 0.62 * t)), (t) => [radius * 0.12 * rounded(t, 0.3), radius * 0.15 * rounded(t, 0.3)], UP, 7, 7)
    })
  }
  const reach = wingAt(share)
  if (reach > 5) {
    bothSides((way) =>
      put((t) => at(way * (radius * 0.7 + t * reach), radius * (0.12 - 0.24 * t), reach * 0.16 * t * t), (t) => [long * (0.24 + 0.1 * t) * rounded(t, 0.16), radius * (0.17 - 0.08 * t) * rounded(t, 0.16)], UP, 10),
    )
  }
  if (share > 0.52 && share < 0.9) put((t) => at(0, -radius * (0.86 + 1.15 * t), radius * 0.5 * t), (t) => [radius * 0.13 * rounded(t, 0.2), long * 0.24 * rounded(t, 0.2)], BACK, 7, 8)
}

function addRib(whale: HullBox, rib: RibSpec, side: 1 | -1): void {
  const { thickness } = rib
  // Thick at the joint, flat in the middle and a little wider again before it ends.
  const girth = (t: number): Girth => {
    const joint = 1 - MathUtils.smoothstep(t, 0, 0.16)
    const flat = 0.6 + joint * 0.32 - t * 0.1
    const deep = 0.86 + 0.26 * Math.sin(t * Math.PI) ** 2 + joint * 0.1
    const end = rounded(t, 0.07)
    return [thickness * flat * end, thickness * deep * end]
  }
  whale.add('paint', sweep({ way: (t) => vector(ribAt(rib, t, side)), girth, rows: 30, sides: 11, up: BACK }), IVORY)
}

const curveThrough = (points: readonly Vec3[], side = 1): CatmullRomCurve3 => new CatmullRomCurve3(points.map(({ x, y, z }) => at(x * side, y, z)), false, 'centripetal')

/** The lower one: a bow with a hook for the muscle, and it does not touch the one on the other side. */
function addJaw(whale: HullBox, side: 1 | -1): void {
  const bow = curveThrough(LOWER_JAW, side)
  whale.add('paint', sweep({
    way: (t) => bow.getPoint(t),
    girth: (t) => [(17 - 7 * t) * rounded(t, 0.08), (25 - 11 * t + 9 * (1 - MathUtils.smoothstep(t, 0, 0.12))) * rounded(t, 0.08)],
    rows: 46,
    sides: 14,
  }), IVORY)
  const hook = bow.getPoint(0.17)
  whale.add('paint', sweep({ way: (t) => at(hook.x - side * 8 * t, hook.y + 8 + 42 * t, hook.z + 26 * t * t), girth: (t) => [8 * rounded(t, 0.3), (24 - 14 * t) * rounded(t, 0.3)], rows: 9, sides: 9, up: BACK }), IVORY)
}

const beak = curveThrough(UPPER_JAW)
/** Half the width of the beak, from the skull to its tip. */
const beakAt = (t: number): number => MathUtils.lerp(92, 20, t ** 0.72)

function addSkull(whale: HullBox): void {
  const { x, y, z } = SKULL.middle
  // The back of the head slopes up to a crest like a roof.
  whale.add('paint', sweep({
    way: (t) => at(x, y - 6 + 18 * Math.sin(t * Math.PI), z + 92 - t * 208),
    girth: (t) => [(100 - 22 * t) * rounded(t, 0.36), (88 - 36 * t) * rounded(t, 0.4)],
    rows: 30,
    sides: 32,
    bulge: (t, around) => 1 + 0.07 * Math.cos(around * 2) - 0.05 * Math.abs(Math.sin(around * 4)) * Math.sin(t * Math.PI),
  }), IVORY)
  const crest = (t: number): Vector3 => {
    const angle = MathUtils.lerp(0.06, 0.94, t) * Math.PI
    return at(Math.cos(angle) * 90, y + 10 + Math.sin(angle) * 71, z - 8 - 34 * Math.sin(angle))
  }
  whale.add('paint', sweep({ way: crest, girth: (t) => [20 * rounded(t, 0.3), 13 * rounded(t, 0.3)], rows: 20, sides: 10, up: BACK }), IVORY)
  bothSides((side) => {
    // Two long bones in the middle of the beak, with a gap that nostrils end in.
    whale.add('paint', sweep({ way: (t) => beak.getPoint(t * 0.995).add(at(side * MathUtils.lerp(23, 8, Math.min(1, t * 3)), 15 - 6 * t, 0)), girth: (t) => [(12 - 5 * t) * rounded(t, 0.06), (13 - 6 * t) * rounded(t, 0.06)], rows: 34, sides: 10 }), IVORY)
    // A sloping plate on either side of them.
    whale.add('paint', sweep({ way: (t) => beak.getPoint(t * 0.97).add(at(side * beakAt(t) * 0.56, 2 - beakAt(t) * 0.12, 0)), girth: (t) => [beakAt(t) * 0.5 * rounded(t, 0.07), (13 - 5 * t) * rounded(t, 0.07)], rows: 34, sides: 14, up: at(side * 0.42, 1, 0) }), IVORY)
    addBrow(whale, side)
  })
  whale.add('paint', sweep({ way: (t) => beak.getPoint(t * 0.9).add(at(0, -12, 0)), girth: (t) => [10 * rounded(t, 0.08), (24 - 14 * t) * rounded(t, 0.08)], rows: 24, sides: 9 }), IVORY)
}

/** The wing of bone above an eye, the arch that the eye looked through, and the joint of the jaw behind it. */
function addBrow(whale: HullBox, side: 1 | -1): void {
  const { y, z } = SKULL.middle
  whale.add('paint', sweep({ way: (t) => at(side * (52 + 122 * t), y + 26 - 54 * t * t, z - 50 - 16 * t), girth: (t) => [(50 - 14 * t) * rounded(t, 0.12), (21 - 8 * t) * rounded(t, 0.12)], rows: 18, sides: 14 }), IVORY)
  const eye = at(side * 158, y - 42, z - 64)
  whale.add('paint', sweep({
    way: (t) => {
      const angle = MathUtils.lerp(-0.22, 1.18, t) * Math.PI
      return at(eye.x - side * 6 * Math.sin(angle), eye.y + Math.sin(angle) * 29, eye.z + Math.cos(angle) * 35)
    },
    girth: (t) => [12 * rounded(t, 0.2), 9 * rounded(t, 0.2)],
    rows: 24,
    sides: 10,
    up: at(1, 0, 0),
  }), IVORY)
  whale.add('paint', sweep({ way: (t) => at(side * (66 + 56 * t), y - 18 - 54 * t, z + 34 - 34 * t), girth: (t) => [(34 - 10 * t) * rounded(t, 0.24), (32 - 8 * t) * rounded(t, 0.24)], rows: 14, sides: 14 }), IVORY)
}

const PLATES = 62

/** What is left of the comb that this whale sieved its food with. */
function addBaleen(whale: HullBox, side: 1 | -1): void {
  const dice = createDice(side > 0 ? 311 : 97)
  for (let i = 0; i < PLATES; i++) {
    // Whole stretches of it are gone.
    const gone = Math.sin(i * 0.37 + side * 1.9) > 0.42 || dice() < 0.16
    if (gone) continue
    const t = 0.08 + (i / PLATES) * 0.86
    const root = beak.getPoint(t).add(at(side * beakAt(t) * 0.86, -beakAt(t) * 0.24, 0))
    const length = (30 + 46 * Math.sin(t * Math.PI) ** 0.8) * (0.62 + dice() * 0.42)
    const swing = (dice() - 0.5) * 9
    whale.add('paint', sweep({ way: (k) => at(root.x + side * 7 * k * k, root.y - length * k, root.z + swing * k * k), girth: (k) => [10 * (1 - k * 0.82) * rounded(k, 0.1), 0.9], rows: 6, sides: 5, up: BACK }), HORN)
  }
}

/** A long bone: wide at both joints, with a waist between them. */
function addBone(whale: HullBox, from: Vector3, to: Vector3, joint: number, waist: number, flat = 0.72): void {
  whale.add('paint', sweep({
    way: (t) => from.clone().lerp(to, t),
    girth: (t) => {
      const wide = MathUtils.lerp(waist, joint, Math.abs(t * 2 - 1) ** 2.4) * rounded(t, 0.09)
      return [wide, wide * flat]
    },
    rows: 10,
    sides: 9,
    // Two knuckles at either end
    bulge: (t, around) => 1 + 0.16 * Math.cos(around * 2) * Math.abs(t * 2 - 1) ** 6,
  }), IVORY)
}

const KNUCKLES = 6

function addFlipper(whale: HullBox, side: 1 | -1): void {
  const mirrored = ({ x, y, z }: Vec3): Vector3 => at(x * side, y, z)
  const [shoulder, elbow, wrist] = [FLIPPER.shoulder, FLIPPER.elbow, FLIPPER.wrist].map(mirrored)
  // The shoulder blade is a fan that rests on the ribs.
  const fan = at(side * 142, 204, -366)
  whale.add('paint', sweep({ way: (t) => shoulder.clone().lerp(fan, t), girth: (t) => [(17 + 84 * MathUtils.smoothstep(t, 0.08, 0.9)) * rounded(t, 0.07), (15 - 9 * MathUtils.smoothstep(t, 0, 0.4)) * rounded(t, 0.07)], rows: 20, sides: 18, up: at(side, 0.4, 0), bulge: (t, around) => 1 + 0.9 * Math.exp(-(((around - Math.PI / 2) / 0.24) ** 2)) * Math.sin(t * Math.PI) }), IVORY)
  addBone(whale, shoulder, elbow, 27, 17)
  const across = new Vector3().subVectors(wrist, elbow).cross(at(side * 0.5, 1, 0)).normalize()
  for (const [way, joint, waist] of [[1, 17, 10], [-1, 14, 8]] as const) {
    addBone(whale, elbow.clone().addScaledVector(across, way * 14), wrist.clone().addScaledVector(across, way * 20), joint, waist)
  }
  const dice = createDice(43)
  FLIPPER.fingers.map(mirrored).forEach((tip, finger) => {
    const root = wrist.clone().addScaledVector(across, 24 - finger * 16)
    // Pebbles between the arm and the fingers
    addBone(whale, root.clone().lerp(tip, -0.05), root.clone().lerp(tip, 0.07), 9.5, 8.5, 0.8)
    for (let i = 0; i < KNUCKLES; i++) {
      const [from, to] = [i, i + 1].map((k) => 0.1 + (k / KNUCKLES) ** 0.9 * 0.9)
      const droop = (share: number): Vector3 => root.clone().lerp(tip, share).add(at(0, -10 * share * share + (dice() - 0.5) * 1.6, 0))
      const wide = MathUtils.lerp(10.5, 3.6, i / (KNUCKLES - 1))
      addBone(whale, droop(from + 0.006), droop(to - 0.012), wide, wide * 0.58)
    }
  })
}
