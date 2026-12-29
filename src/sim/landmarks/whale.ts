import { mix, smoothstep, type Vec3, vec3 } from '../math.ts'
import type { Sphere } from '../types.ts'
import { chain } from './spheres.ts'

// Something as long as a small moon is wide came here to rest. Its ribs still stand, and
// ships fly through them like through a cathedral. It looks towards -Z.

/** Meters along the body, from the last bone of the skull to the tip of the tail. */
const SPINE = { from: -520, to: 1240 } as const
export const VERTEBRAE = 38
export const RIBS = 13

/** Where the spine runs at a share of its length: up over the chest, down to the tail and never quite straight. */
export const spineAt = (share: number): Vec3 =>
  vec3(26 * Math.sin(share * 7), 236 + 74 * Math.sin(share * Math.PI * 0.9) - 330 * share ** 2.2, mix(SPINE.from, SPINE.to, share))

/** Radius of the bones of the spine there. They are the strongest behind the ribs. */
export const boneAt = (share: number): number => share < 0.45 ? mix(27, 40, share / 0.45) : mix(40, 7, ((share - 0.45) / 0.55) ** 1.2)

/** How far the blade on the back of a vertebra rises above it: the farthest behind the chest, and not at all at the tail. */
export const bladeAt = (share: number): number => boneAt(share) * (1.5 + 1.5 * Math.sin(Math.min(1, share * 1.25) * Math.PI)) * (1 - smoothstep(0.72, 0.95, share))
/** How far its wings reach to the sides. They get wide where the strongest muscles were. */
export const wingAt = (share: number): number => boneAt(share) * (0.95 + 1.9 * smoothstep(0.4, 0.52, share)) * (1 - smoothstep(0.6, 0.88, share))

export interface RibSpec {
  /** Where it leaves the spine, as a share of its length. */
  share: number
  /** Half the width of the chest and its height there. */
  width: number
  height: number
  /** Meters its lower end hangs behind the upper one. */
  lean: number
  thickness: number
}

export const ribs: readonly RibSpec[] = Array.from({ length: RIBS }, (_, i) => {
  const t = i / (RIBS - 1)
  const swell = Math.sin((0.2 + t * 0.62) * Math.PI)
  return { share: 0.035 + t * 0.4, width: 232 * swell ** 0.6, height: 520 * swell ** 0.7 * (1 - t * 0.24), lean: 50 + t * 120, thickness: 15 - t * 4 }
})

/** A point on a rib, 0 at the spine and 1 at its loose end. `side` is 1 or -1. */
export function ribAt({ share, width, height, lean }: RibSpec, t: number, side: number): Vec3 {
  const root = spineAt(share)
  // A little more than a quarter of an ellipse down the side, then back in below the belly.
  const angle = mix(0.06, 0.86, t) * Math.PI
  return vec3(root.x + side * Math.sin(angle) * width, root.y - (1 - Math.cos(angle)) * height * 0.5, root.z + lean * t ** 1.5)
}

/** The upper jaw and both lower ones, from the joint to the tip. */
export const UPPER_JAW: readonly Vec3[] = [vec3(0, 200, -600), vec3(0, 236, -760), vec3(0, 214, -940), vec3(0, 140, -1120)]
export const LOWER_JAW: readonly Vec3[] = [vec3(118, 96, -596), vec3(206, 30, -760), vec3(190, -14, -950), vec3(64, -8, -1136)]
export const SKULL = { middle: vec3(0, 176, -596), radius: 104 } as const

/** Shoulder, elbow, wrist and the tips of the fingers. */
export const FLIPPER = {
  shoulder: vec3(196, 60, -400),
  elbow: vec3(330, -70, -330),
  wrist: vec3(446, -150, -190),
  fingers: [vec3(604, -190, -60), vec3(602, -226, 30), vec3(556, -240, 116), vec3(486, -230, 170)],
} as const

/** The bone above the right eye, and the edge of the beak with whatever hangs from it. */
const BROW: readonly Vec3[] = [vec3(70, 200, -648), vec3(176, 152, -664)]
const BEAK_EDGE: readonly Vec3[] = [vec3(56, 176, -640), vec3(42, 210, -760), vec3(30, 188, -940), vec3(12, 122, -1100)]

const flip = ({ x, y, z }: Vec3): Vec3 => vec3(-x, y, z)
const alongPath = (points: readonly Vec3[], radius: number, step: number): Sphere[] => points.slice(1).flatMap((to, i) => chain(points[i], to, radius, step))

/** Everything that a whale has on both of its sides. */
const besides = (turned: (point: Vec3) => Vec3): Sphere[] => [
  ...alongPath(LOWER_JAW.map(turned), 25, 40),
  ...alongPath(BROW.map(turned), 28, 36),
  ...alongPath(BEAK_EDGE.map(turned), 26, 40),
  ...alongPath([FLIPPER.shoulder, FLIPPER.elbow, FLIPPER.wrist].map(turned), 26, 38),
  ...FLIPPER.fingers.flatMap((tip) => chain(turned(FLIPPER.wrist), turned(tip), 13, 28)),
]

/** Blades and wings shorter than this hide in the sphere of their bone. */
const SHORT = 30

function vertebra(share: number): Sphere[] {
  const middle = spineAt(share)
  const bone = boneAt(share)
  const [blade, wing] = [bladeAt(share), wingAt(share)]
  const beside = (x: number, y: number): Sphere => ({ position: vec3(middle.x + x, middle.y + y, middle.z), radius: 16 })
  return [
    { position: middle, radius: bone * 1.2 },
    ...(blade > SHORT ? [0.5, 0.88].map((t) => beside(0, bone * 0.72 + blade * t)) : []),
    ...(wing > SHORT ? [-0.9, -0.5, 0.5, 0.9].map((t) => beside(Math.sign(t) * bone * 0.7 + wing * t, 0)) : []),
  ]
}

export const whale: Sphere[] = [
  ...Array.from({ length: VERTEBRAE }, (_, i) => vertebra(i / (VERTEBRAE - 1))).flat(),
  // The gaps between the spheres of a rib are too narrow for any ship.
  ...[1, -1].flatMap((side) =>
    ribs.flatMap((rib) => Array.from({ length: 15 }, (_, i) => ({ position: ribAt(rib, 0.04 + (i / 14) * 0.96, side), radius: rib.thickness * 1.15 }))),
  ),
  { position: SKULL.middle, radius: SKULL.radius },
  ...alongPath(UPPER_JAW, 40, 46),
  ...besides((point) => point),
  ...besides(flip),
]
