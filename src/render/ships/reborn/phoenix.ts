import { type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three'
import { CHARRED_STONE, SLAB, SOOTY_STONE } from '../../structures/ancients.ts'
import { addBurningFeather, type BurningFeather } from '../../structures/firebird/burning-feather.ts'
import { addHead } from '../../structures/firebird/head.ts'
import { heatAlong } from '../../structures/firebird/heat.ts'
import { curvedBone } from '../../structures/parts.ts'
import { createSection, type Section } from '../../structures/structure.ts'
import { clad, evenly, limb } from '../kit/cladding.ts'
import { coreOf } from '../kit/loft.ts'
import { turned } from '../kit/parts.ts'
import { bodySkin, curve } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'
import { flameSheets } from './reborn-fire.ts'

// The Firebird after his rebirth, the size of a ship and all fire. He flies along
// the Z axis, beak towards -Z, and his wings beat on their own.

/** Whatever survived the fire is black. */
const STONES = [CHARRED_STONE, SOOTY_STONE] as const

/** His head is the same as before, only smaller. */
const HEAD_SCALE = 0.155
/** Where the neck of the large head ends, and where it belongs on the small body. */
const HEAD_FROM = new Vector3(0, 146, -6)
const HEAD_TO = new Vector3(0, 3.4, -19)

/** The right shoulder. */
export const SHOULDER = new Vector3(3.6, 1.8, -8)
const ELBOW = new Vector3(11.5, 2.6, -4.6)
const WRIST = new Vector3(21, 3, 2.6)
const COVERTS = 5

interface Feather {
  root: Vector3
  tip: Vector3
  look: BurningFeather
}

/** The middle one and the right half of his tail. */
const TAIL: readonly Feather[] = Array.from({ length: 3 }, (_, i) => {
  const root = new Vector3(i * 0.7, 0.8, 19 - i * 1.6)
  const course = new Vector3(Math.sin(i * 0.2), 0.05 - i * 0.02, Math.cos(i * 0.2))
  return {
    root,
    tip: root.clone().addScaledVector(course, 38 - i * 5),
    look: { width: 2.5, thickness: 0.55, bend: 1.6, heat: [0.95, 0.75], mirrored: i > 0, stones: STONES },
  }
})

/** Along the arm of the right wing, 0 at the shoulder and 1 at the wrist. */
const alongArm = (u: number): Vector3 => (u < 0.5 ? SHOULDER.clone().lerp(ELBOW, u * 2) : ELBOW.clone().lerp(WRIST, u * 2 - 1))

/** The long feathers of the right wing, from the body outwards. */
const FLIGHT: readonly Feather[] = Array.from({ length: 7 }, (_, i) => {
  const u = i / 6
  const course = new Vector3(MathUtils.lerp(0.12, 1, u ** 1.2), MathUtils.lerp(-0.03, 0.08, u), MathUtils.lerp(1, 0.56, u ** 1.4)).normalize()
  const root = alongArm(MathUtils.lerp(0.08, 1, u))
  return {
    root,
    tip: root.clone().addScaledVector(course, MathUtils.lerp(17, 33, MathUtils.smoothstep(u, 0, 0.9))),
    look: { width: MathUtils.lerp(1.9, 2.4, u), thickness: 0.5, bend: 1.1, heat: [1, 0.72], stones: STONES },
  }
})

/** Where ribbons of light grow from: the ends of the tail, and the end of the right wing measured from its shoulder. */
export const TAIL_TIPS = TAIL.map(({ tip }) => tip)
export const WING_TIP = FLIGHT[FLIGHT.length - 1].tip.clone().sub(SHOULDER)

const trunk = bodySkin((z) => {
  const [width, top, bottom, y] = profile(z)
  return { x: 0, y, width, top, bottom, edge: 1 }
})
const profile = curve([
  [-22, 1.9, 2, 2, 2.4], [-16, 3.2, 3, 3.6, 1.2], [-7, 5.3, 4.4, 5, 0], [4, 4.6, 3.8, 4.2, -0.1], [14, 2.9, 2.6, 2.6, 0.2], [23, 1.2, 1.2, 1.2, 0.7],
])

export function buildReborn(): Section {
  const bird = createSection()
  bird.add('glow', heatAlong(coreOf(trunk, -21.8, 22.8, 0.42, 26, 28), ({ z }) => 1 - Math.abs(z + 6) / 46))
  // Pointed scales would be too small to see, so rows of plates slide over each other instead.
  clad(bird, trunk, {
    rows: [-21, -17, -12.6, -7.8, -2.6, 3, 8.8, 14.6, 21],
    columns: evenly(-180, 180, 8),
    style: { ...SLAB, lift: 0.36, depth: 0.9, gap: 0.2, bevel: 0.14, cut: 0.7, worn: 0.5, step: 2.4 },
    tone: (row, column) => ((row * 3 + column) % 4 === 0 ? SOOTY_STONE : CHARRED_STONE),
  })
  const head = createSection()
  addHead(head)
  bird.join(head.transform(new Matrix4().makeScale(HEAD_SCALE, HEAD_SCALE, HEAD_SCALE).setPosition(HEAD_TO.clone().addScaledVector(HEAD_FROM, -HEAD_SCALE))))

  for (const { root, tip, look } of TAIL) addBurningFeather(bird, root, tip, look)
  // Claws ready to grab
  for (const [turn, x] of [[-20, 1.2], [6, 2.4]] as const) {
    const claw = curvedBone(new Vector3(), 3.4, 80, -40, 1, 1).rotateY(MathUtils.degToRad(90 + turn))
    bird.add('paint', claw.translate(x, -7.4, 1), { color: SOOTY_STONE, mirrored: true })
  }
  bird.add('metal', turned([[-3, 1], [-2.4, 1.7], [2.4, 1.5], [3, 1]], 12).rotateX(0.7).translate(2, -4.6, 1), { color: TONE.titanium, mirrored: true })
  return bird
}

/** The right wing, measured from the shoulder it beats around. */
export function buildRebornWing(): Section {
  const wing = createSection()
  for (const [from, to, thick, thin] of [[SHOULDER, ELBOW, 2.2, 1.6], [ELBOW, WRIST, 1.6, 0.9]] as const) {
    const length = from.distanceTo(to)
    const bone = limb(from, to, (z) => {
      const radius = MathUtils.lerp(thick, thin, z / length)
      return { x: 0, y: 0, width: radius, top: radius, bottom: radius * 0.8, edge: 1 }
    })
    wing.add('glow', heatAlong(coreOf(bone, 0, length, 0.3, 4, 14), () => 0.9))
    clad(wing, bone, {
      rows: evenly(0.2, length, 3),
      columns: evenly(-180, 180, 5),
      style: { ...SLAB, lift: 0.3, depth: 0.6, gap: 0.16, bevel: 0.1, cut: 0.4, worn: 0.4, step: 2 },
      tone: (row, column) => ((row + column) % 3 === 0 ? SOOTY_STONE : CHARRED_STONE),
    })
  }
  wing.add('metal', turned([[-1.4, 1], [-1, 2.3], [1, 2.3], [1.4, 1]], 16).rotateY(0.9).translate(ELBOW.x, ELBOW.y, ELBOW.z), { color: TONE.titanium })

  for (const { root, tip, look } of FLIGHT) addBurningFeather(wing, root, tip, look)
  for (let i = 0; i < COVERTS; i++) {
    const u = (i + 0.4) / COVERTS
    const course = new Vector3(MathUtils.lerp(0.1, 0.8, u), 0.02, 1).normalize()
    const root = alongArm(u).add(new Vector3(0, 1.1, -0.6))
    addBurningFeather(wing, root, root.clone().addScaledVector(course, 11 + u * 3), { width: 1.7, thickness: 0.42, bend: 0.5, heat: [0.9, 0.95], stones: STONES })
  }
  return wing.transform(new Matrix4().makeTranslation(-SHOULDER.x, -SHOULDER.y, -SHOULDER.z))
}

/** The same point on the other side. */
export const toLeft = ({ x, y, z }: Vector3): Vector3 => new Vector3(-x, y, z)

export function buildTailFlames(): BufferGeometry {
  const left = TAIL.slice(1).map(({ root, tip }) => ({ root: toLeft(root), tip: toLeft(tip) }))
  return flameSheets([...TAIL, ...left])
}

/** Flames of one wing, measured from its shoulder. */
export const buildWingFlames = (side: 1 | -1): BufferGeometry =>
  flameSheets(FLIGHT).translate(-SHOULDER.x, -SHOULDER.y, -SHOULDER.z).scale(side, 1, 1)
