import { type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three'
import { BODY, CRAWLER, EYE, FRAME, GIRDER_ENDS, girderAt, HORN_RADIUS, hornAt, RADIATOR, SILOS, STRUTS, TOWER } from '../../sim/landmarks/drill.ts'
import type { Vec3 } from '../../sim/math.ts'
import { addMast, addWindows, at, type HullBox, LAMP, mostly, type Tones } from '../ships/hulls/fittings.ts'
import { evenly } from '../ships/kit/cladding.ts'
import { createDice } from '../ships/kit/dice.ts'
import { type Corner, lying, scaled, symmetric } from '../ships/kit/hull.ts'
import { beam, block, hoop, pipe, turned } from '../ships/kit/parts.ts'
import { SWATCH } from '../ships/kit/plating.ts'
import { TONE } from '../ships/kit/tones.ts'
import { type Chore, slabs } from './building.ts'
import type { LargeCoat } from './coats.ts'

// The Bull, a machine that opened planets to see what was inside, until one of them broke
// for good and took half of it along. What it dug with is in bull-cutter.ts.

/** Ox blood under a hundred years of soot, and stripes for everybody who came too close. */
export const BULL_LOOK: LargeCoat = { colors: ['#7c221c', '#4b4644', '#cdbd98', '#1f1b1b'], finish: { metalness: 0.3, roughness: 0.95, shine: 1.3, contrast: 0.45, wear: 1, bare: '#a8937e', grime: 1.2, lamps: 1.6 } }

/** Longest side of a triangle on its walls, in meters. */
const WALL = 32
const PLATE = { size: 105, slant: 16, lift: [2, 9], flat: WALL, edges: { gap: 0.9, bevel: 1.1, worn: 4 }, busy: 0.62 } as const

/** Half a cut through the body, from top to bottom. */
const TRUNK: readonly Corner[] = [[128, BODY.height], [BODY.width, 112], [BODY.width, -88], [168, -BODY.height]]
const BROW: readonly Corner[] = [[150, 46], [232, 14], [232, -26], [150, -44]]
const BRIDGE: readonly Corner[] = [[34, 74], [62, 48], [74, -20], [74, -40]]

/** The farther back, the less of the armor is left. */
const torn = (tones: Tones): Tones => (place) => {
  const gone = MathUtils.smoothstep(place.u, BODY.to - 330, BODY.to)
  if (place.dice() < gone * 0.75) return null
  return place.u > BODY.to - 190 && place.dice() < 0.6 ? 'dark' : tones(place)
}

const outline = symmetric(TRUNK)
const trunk = lying([{ at: BODY.from, outline: scaled(outline, 0.86) }, { at: BODY.from + 70, outline }, { at: BODY.to, outline }])
/** Sides that lie in the middle have no twin. */
const shell = (side: number, tones: Tones): Chore => (bull) =>
  slabs(bull, trunk, [BODY.from + 4, BODY.to - 6], [side], { ...PLATE, seed: 6100 + side * 100, swatch: torn(tones), mirrored: side < 3 })

const addTrunk: Chore = (bull) => {
  bull.add('works', trunk.core(BODY.from, BODY.to, 7, 26), { color: TONE.gunmetal })
  // Somebody has found a way to live in it. Three cabins out of three hundred are lit.
  for (const across of [0.3, 0.42, 0.72]) addWindows(bull, trunk, { side: 1, across, along: [-330, 210], step: 15, size: [6, 2.6], lift: 9.5, asleep: 0.9, fitting: { mirrored: across !== 0.42 } })
}

const stripes: Tones = ({ u, across }) => (Math.floor((u + across * 46) / 34) % 2 === 0 ? 'accent' : 'dark')

/** A bar from horn to horn with two eyes below it. One of them still follows whoever flies past. */
const addBrow: Chore = (bull) => {
  const front = symmetric(BROW)
  const shift: Corner = [0, 152]
  const brow = lying([{ at: -540, outline: scaled(front, 0.74, 0.5), shift: [0, 170] }, { at: -486, outline: front, shift }, { at: -300, outline: scaled(front, 1.06, 1.3), shift }])
  bull.add('works', brow.core(-540, -300, 5, 6), { color: TONE.graphite })
  slabs(bull, brow, [-538, -486], [7, 0, 6], { ...PLATE, size: 34, slant: 0, lift: [2, 4], seed: 6500, swatch: stripes })
  slabs(bull, brow, [-484, -302], [7, 0, 1, 2, 4, 5, 6], { ...PLATE, size: 62, seed: 6600, swatch: mostly('main', 'dark', 0.12, 0.02) })
  slabs(bull, brow, [-538, -486], [1, 2, 3, 4, 5], { ...PLATE, size: 40, seed: 6700, swatch: () => 'dark' })
  for (const side of [-1, 1]) {
    const root = hornAt(0.045)
    const next = hornAt(0.1)
    const collar = hoop([[-24, HORN_RADIUS.root * 0.9], [-24, HORN_RADIUS.root * 1.34], [2, HORN_RADIUS.root * 1.34], [12, HORN_RADIUS.root * 1.16], [12, HORN_RADIUS.root * 0.9]], 36)
      .lookAt(at(side * (next.x - root.x), next.y - root.y, next.z - root.z))
      .translate(side * root.x, root.y, root.z)
    bull.add('metal', collar, { color: TONE.gunmetal })
    addEye(bull, at(side * EYE.x, EYE.y, EYE.z), side < 0)
  }
}

const put = (part: BufferGeometry, { x, y, z }: Vec3): BufferGeometry => part.translate(x, y, z)

function addEye(bull: HullBox, place: Vector3, isAwake: boolean): void {
  bull.add('metal', put(turned([[74, 16], [38, 34], [-16, EYE.radius], [-22, 36], [-22, 31], [2, 27], [4, 4]], 28), place), { color: TONE.gunmetal })
  bull.add('metal', Array.from({ length: 5 }, (_, i) => put(block(2.4, 62, 3, 0.4).translate((i - 2) * 11.5, 0, -23), place)), { color: TONE.steel })
  if (isAwake) bull.add('glow', put(turned([[-3, 1], [-5, 9], [-2, 19], [0, 20], [1, 1]], 24), place), { color: '#ff5a26' })
}

const addTower: Chore = (bull) => {
  const walls = symmetric(BRIDGE)
  const shift: Corner = [0, TOWER.y]
  const tower = lying([{ at: TOWER.from, outline: scaled(walls, 0.7), shift: [0, TOWER.y - 12] }, { at: -150, outline: walls, shift }, { at: 40, outline: walls, shift }, { at: TOWER.to, outline: scaled(walls, 0.8), shift: [0, TOWER.y - 8] }])
  bull.add('works', tower.core(TOWER.from, TOWER.to, 3, 8), { color: TONE.graphite })
  slabs(bull, tower, [TOWER.from + 2, TOWER.to - 2], [0, 1, 2, 7], { ...PLATE, size: 44, slant: 6, lift: [1, 4], seed: 6800, swatch: mostly('main', 'second', 0.3, 0.05), mirrored: true })
  for (const across of [0.24, 0.5, 0.76]) addWindows(bull, tower, { side: 1, across, along: [-160, 40], step: 9, size: [4.4, 2.4], lift: 4.4, asleep: 0.82, fitting: { mirrored: across !== 0.5 } })
  addMast(bull, at(26, BODY.height + 104, 20), 150, { bars: 5, width: 2.2 })
  addMast(bull, at(-34, BODY.height + 104, -70), 84, { bars: 3, width: 1.8 })
}

/** Rock gets hot when it is ground to flour. */
const addRadiators: Chore = (bull) => {
  const fins = evenly(RADIATOR.from, RADIATOR.to, 16).map((z) => block(34, 176, 7, 1.4).translate(BODY.width + 8, RADIATOR.y, z))
  bull.add('metal', fins, { color: TONE.steel, mirrored: true })
  bull.add('metal', [-80, 104].map((y) => block(26, 14, 300, 3).translate(BODY.width + 10, y, 115)), { color: TONE.gunmetal, mirrored: true })
  bull.add('metal', [-46, 10, 62].map((y) => pipe([at(BODY.width - 4, y, -52), at(BODY.width + 24, y, -34), at(BODY.width + 24, y, 262), at(BODY.width - 4, y, 282)], 6, 8)), { color: TONE.copper, mirrored: true })
}

const TREADS = 52

/** Crawlers that held on to the walls of the tunnel. */
const addCrawler: Chore = (bull) => {
  const { x, y, from, to, radius } = CRAWLER
  const straight = to - from
  const round = Math.PI * radius
  const length = 2 * (straight + round)
  const treads: BufferGeometry[] = []
  for (let i = 0; i < TREADS; i++) {
    const way = (i / TREADS) * length
    // Along the ground, up around the last wheel, back below the body and down again.
    const [z, height, angle] = way < straight ? [from + way, -radius, 0]
      : way < straight + round ? [to + Math.sin((way - straight) / radius) * radius, -Math.cos((way - straight) / radius) * radius, (way - straight) / radius]
      : way < 2 * straight + round ? [to - (way - straight - round), radius, Math.PI]
      : [from - Math.sin((way - 2 * straight - round) / radius) * radius, Math.cos((way - 2 * straight - round) / radius) * radius, Math.PI + (way - 2 * straight - round) / radius]
    const place = new Matrix4().makeRotationX(-angle).setPosition(x, y + height, z)
    treads.push(block(104, 9, (length / TREADS) * 0.86, 2).applyMatrix4(place), block(108, 13, 7, 1.6).translate(0, -7, 0).applyMatrix4(place))
  }
  bull.add('metal', treads, { color: TONE.gunmetal, mirrored: true })
  const wheels = evenly(from, to, 9).map((z, i, all) => {
    const size = i === 0 || i === all.length - 1 ? radius - 6 : radius - 13
    // A rim, a dish and a hub, and the same once more on the other end of the axle
    const half = [[0, 0.7], [22, 0.7], [26, 1], [44, 1], [44, 0.84], [32, 0.76], [28, 0.36], [48, 0.3], [52, 0.2]] as const
    const rows = [...half.toReversed().map(([across, wide]) => [-across, wide * size] as const), ...half.slice(1).map(([across, wide]) => [across, wide * size] as const)]
    return turned(rows, 22).rotateY(Math.PI / 2).translate(x, y - (radius - 6 - size), z)
  })
  bull.add('metal', wheels, { color: TONE.graphite, mirrored: true })
  bull.add('works', block(40, 52, straight * 0.9, 6).translate(x, y + 26, (from + to) / 2), { color: TONE.graphite, mirrored: true })
}

const BELL = [[-40, 23], [-30, 33], [10, 43], [58, 49], [64, 47], [58, 45], [10, 39], [-26, 28]] as const

/** Cold engines at the back, wherever the frame leaves room for them. */
const addEngines: Chore = (bull) => {
  for (const y of [62, -52]) {
    bull.add('metal', hoop(BELL, 30).translate(184, y, BODY.to), { color: TONE.gunmetal, mirrored: true })
    bull.add('metal', turned([[-34, 26], [-30, 25], [-28, 4]], 18).translate(184, y, BODY.to), { color: TONE.soot, mirrored: true })
  }
}

/** Decks, pipes and cables reach out of the broken end. */
const addTear: Chore = (bull) => {
  const dice = createDice(666)
  for (const y of evenly(-160, 170, 7)) {
    const pieces = 5
    for (let i = 0; i < pieces; i++) {
      const wide = (BODY.width * 1.5) / pieces
      const long = 60 + dice() * 130
      bull.add('works', block(wide * (0.8 + dice() * 0.3), 5, long, 1).rotateX((dice() - 0.5) * 0.16).translate((i - (pieces - 1) / 2) * wide, y, BODY.to - 34 + long / 2), { color: dice() < 0.5 ? TONE.steel : TONE.soot })
    }
  }
  for (let i = 0; i < 30; i++) {
    const [x, y] = [(dice() - 0.5) * 330, (dice() - 0.5) * 310]
    const swing = at((dice() - 0.5) * 120, (dice() - 0.5) * 120, 90 + dice() * 200)
    const root = at(x, y, BODY.to - 30)
    const middle = root.clone().addScaledVector(swing, 0.5).add(at((dice() - 0.5) * 70, (dice() - 0.5) * 70, 0))
    bull.add('metal', pipe([root, middle, root.clone().add(swing)], 2 + dice() ** 2 * 7, 6), { color: [TONE.hose, TONE.copper, TONE.steel][i % 3] })
  }
}

const pointOf = ({ x, y, z }: Vec3): Vector3 => at(x, y, z)

const addFrame: Chore = (bull) => {
  GIRDER_ENDS.forEach((end, corner) => {
    const stops = evenly(FRAME.from - 30, end, 9)
    bull.add('paint', stops.slice(1).map((z, i) => beam(pointOf(girderAt(corner, stops[i] - 3)), pointOf(girderAt(corner, z + 3)), 27, 27)), { swatch: SWATCH.main })
    bull.add('metal', stops.map((z) => put(block(38, 38, 13, 2), girderAt(corner, z))), { color: TONE.gunmetal })
  })
  for (const { from, to, isBrace } of STRUTS) {
    const width = isBrace ? 9 : 13
    bull.add('metal', beam(pointOf(from), pointOf(to), width, width), { color: isBrace ? TONE.gunmetal : TONE.steel })
  }
  bull.add('glow', [1, 3].map((corner) => put(block(9, 9, 9, 1.4), girderAt(corner, GIRDER_ENDS[corner] + 12))), { color: LAMP.port })
}

const addSilos: Chore = (bull) => {
  const { y, radius, half, places } = SILOS
  const shape = [[-half, 20], [8 - half, 42], [28 - half, radius], [half - 28, radius], [half - 8, 42], [half, 20]] as const
  places.forEach(({ x, z }, i) => {
    bull.add('paint', turned(shape, 26).translate(x, y, z), { swatch: i === 0 ? SWATCH.accent : SWATCH.second })
    bull.add('metal', [-56, 0, 56].map((along) => hoop([[-5, radius - 2], [-5, radius + 5], [5, radius + 5], [5, radius - 2]], 26).translate(x, y, z + along)), { color: TONE.gunmetal })
  })
}

export const BULL: readonly Chore[] = [
  addTrunk,
  shell(7, mostly('main', 'dark', 0.14, 0.03)),
  shell(0, mostly('main', 'second', 0.2, 0.05)),
  shell(1, mostly('main', 'second', 0.2, 0.05)),
  shell(2, mostly('second', 'main', 0.34, 0.07)),
  shell(3, mostly('second', 'dark', 0.4, 0.12)),
  addBrow,
  addTower,
  addRadiators,
  addCrawler,
  addEngines,
  addTear,
  addFrame,
  addSilos,
]
