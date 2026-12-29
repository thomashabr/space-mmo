import { mix, smoothstep, type Vec3, vec3 } from '../math.ts'
import type { Sphere } from '../types.ts'
import { chain, ring } from './spheres.ts'

// The Bull, a machine that opens planets to see what is inside. A cutter head in front,
// two horns beside it, and behind the engines nothing but a torn frame.

/** The cutter: meters along the axis from its tip, and its radius there. */
export const CUTTER: readonly (readonly [z: number, radius: number])[] = [[-1120, 14], [-1060, 74], [-960, 138], [-820, 206], [-660, 262], [-560, 284]]
/** Turned part between the cutter and the body. */
export const NECK = { from: -560, to: -430, radius: 214 } as const
/** Half its width and height. */
export const BODY = { from: -430, to: 500, width: 236, height: 204 } as const
/** What would a bull be without one? */
export const NOSE_RING = { y: -292, z: -500, radius: 66, thickness: 13 } as const
/** The crawlers below the body: their middle, half their length, and the radius of the wheels at both ends. */
export const CRAWLER = { x: 150, y: -236, from: -330, to: 420, radius: 46 } as const
/** Fins on both sides, half sunk into the body. */
export const RADIATOR = { x: 178, y: 12, from: -20, to: 250 } as const
/** The bridge on its back: where it begins and ends, and the height of its middle. */
export const TOWER = { from: -196, to: 96, y: 242 } as const
/** The right one of two. */
export const EYE = { x: 192, y: 204, z: -474, radius: 40 } as const
/** Where the frame begins, where it is torn off, and half its width. */
export const FRAME = { from: 500, to: 1130, half: 122 } as const
/** Two tanks have stayed in it. The third one is somewhere on the way to the next galaxy. */
export const SILOS = { y: -34, radius: 54, half: 92, places: [{ x: -52, z: 610 }, { x: 54, z: 690 }] } as const

const CORNERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const
/** Four girders once carried a refinery. Each of them ends somewhere else. */
export const GIRDER_ENDS: readonly number[] = CORNERS.map(([side, floor]) => FRAME.to - (side * floor + 1) * 90)

/** A point on a girder. What held on for longer was bent outwards when the rest was torn away. */
export function girderAt(corner: number, z: number): Vec3 {
  const [side, floor] = CORNERS[corner % 4]
  const end = GIRDER_ENDS[corner % 4]
  const bent = smoothstep(end - 190, end + 40, z) * 46
  return vec3(side * (FRAME.half + bent), floor * (FRAME.half + bent * 0.5), z)
}

const BAY = { from: 540, length: 84 } as const
/** What is left in every bay, side by side: X is a strut with a brace, | a strut alone. */
const BAYS = ['XXX|', 'XX|X', '|XXX', 'X||X', '|.|.'] as const

export const STRUTS: readonly { from: Vec3; to: Vec3; isBrace: boolean }[] = BAYS.flatMap((bay, k) =>
  [...bay].flatMap((sign, side) => {
    const z = BAY.from + k * BAY.length
    // Every other brace leans the other way.
    const lean = k % 2
    const strut = { from: girderAt(side, z), to: girderAt(side + 1, z), isBrace: false }
    const brace = { from: girderAt(side + lean, z), to: girderAt(side + 1 - lean, z + BAY.length), isBrace: true }
    return sign === '.' ? [] : sign === 'X' ? [strut, brace] : [strut]
  }),
)

const HORN = [vec3(214, 96, -250), vec3(420, 170, -390), vec3(486, 226, -640), vec3(396, 268, -930)] as const
export const HORN_RADIUS = { root: 62, tip: 17 } as const

/** A point on the axis of the right horn, 0 at the body and 1 at its tip. */
export function hornAt(t: number): Vec3 {
  const s = 1 - t
  const weights = [s ** 3, 3 * s * s * t, 3 * s * t * t, t ** 3]
  const sum = (axis: 'x' | 'y' | 'z'): number => HORN.reduce((total, point, i) => total + point[axis] * weights[i], 0)
  return vec3(sum('x'), sum('y'), sum('z'))
}

export const hornRadiusAt = (t: number): number => mix(HORN_RADIUS.root, HORN_RADIUS.tip, t ** 0.8)

const cutter = CUTTER.slice(1).flatMap(([z, radius], i): Sphere[] => {
  const [before, thinner] = CUTTER[i]
  const count = Math.ceil((z - before) / 30)
  // A sphere reaches further forward than a slice of the cone, so all of them sit a little behind.
  return Array.from({ length: count }, (_, k) => {
    const girth = mix(thinner, radius, (k + 1) / count)
    return { position: vec3(0, 0, mix(before, z, (k + 1) / count) + girth * 0.42), radius: girth * 1.04 }
  })
})

const horn = Array.from({ length: 25 }, (_, i): Sphere => ({ position: hornAt(i / 24), radius: hornRadiusAt(i / 24) }))

export const drill: Sphere[] = [
  ...cutter,
  ...ring(NOSE_RING.radius, NOSE_RING.thickness, 18).map(({ position: { x, y }, radius }) => ({ position: vec3(x, y + NOSE_RING.y, NOSE_RING.z), radius })),
  ...[-1, 1].flatMap((side) => chain(vec3(side * CRAWLER.x, CRAWLER.y, CRAWLER.from), vec3(side * CRAWLER.x, CRAWLER.y, CRAWLER.to), CRAWLER.radius, 50)),
  ...horn,
  ...horn.map(({ position, radius }) => ({ position: vec3(-position.x, position.y, position.z), radius })),
  ...[-1, 1].flatMap((side) => [-1, 1].flatMap((floor) => chain(vec3(side * 104, floor * 72, BODY.from + 110), vec3(side * 104, floor * 72, BODY.to - 90), 134, 100))),
  ...[-1, 1].flatMap((floor) => chain(vec3(0, floor * 104, BODY.from + 110), vec3(0, floor * 104, BODY.to - 90), 100, 100)),
  ...[-1, 1].flatMap((side) => chain(vec3(side * RADIATOR.x, RADIATOR.y, RADIATOR.from + 40), vec3(side * RADIATOR.x, RADIATOR.y, RADIATOR.to - 40), 88, 60)),
  ...chain(vec3(0, TOWER.y, TOWER.from + 60), vec3(0, TOWER.y, TOWER.to - 60), 74, 50),
  ...[-1, 1].map((side) => ({ position: vec3(side * EYE.x, EYE.y, EYE.z + 24), radius: EYE.radius })),
  ...GIRDER_ENDS.flatMap((end, corner) => {
    const count = Math.ceil((end - FRAME.from) / 30)
    return Array.from({ length: count + 1 }, (_, i): Sphere => ({ position: girderAt(corner, mix(FRAME.from, end, i / count)), radius: 18 }))
  }),
  ...STRUTS.flatMap(({ from, to }) => chain(from, to, 9, 30)),
  ...SILOS.places.flatMap(({ x, z }) => chain(vec3(x, SILOS.y, z - SILOS.half + 36), vec3(x, SILOS.y, z + SILOS.half - 36), SILOS.radius, 60)),
]
