import { SHIPS } from '../../../sim/config.ts'
import { Assembly } from '../kit/assembly.ts'
import { evenly } from '../kit/cladding.ts'
import { type Corner, type Hull, lying, scaled, symmetric } from '../kit/hull.ts'
import { beam, block, hoop, pipe, turned } from '../kit/parts.ts'
import { plating, SWATCH } from '../kit/plating.ts'
import { TONE } from '../kit/tones.ts'
import { addDish, addMast, addNozzle, addSeat, addStrip, addWindows, at, coat, createModel, type HullBox, type HullLayer, type HullModel, LAMP, mostly, tipped, turretFoot, turretPlaces } from './fittings.ts'

// A warship that grew over decades: two jaws of unequal length around a cannon as long as
// the ship, shells of armor over an open flank full of machinery, and a tower off its middle.

const MAIN = symmetric([[1.7, 1.7], [3.3, 1], [4, 0.2], [4, -1], [2.8, -2.3], [1, -2.8]])
const main = lying([
  { at: -9.5, outline: scaled(MAIN, 0.74, 0.78) },
  { at: -4, outline: scaled(MAIN, 0.94, 0.96) },
  { at: 2, outline: MAIN },
  { at: 11, outline: scaled(MAIN, 1.04) },
])

/** Shells of armor standing off the body, seen from the front on the right side. */
const SHELL: Corner[] = [[1.75, 2.12], [3.5, 1.42], [4.55, 0.36], [4.5, -0.12], [4.1, 0.06], [3.2, 0.96], [1.65, 1.72]]
const shell = (from: number, to: number, size: number): Hull =>
  lying([
    { at: from, outline: scaled(SHELL, size * 0.94) },
    { at: from + 0.5, outline: scaled(SHELL, size) },
    { at: to - 0.4, outline: scaled(SHELL, size * 1.02) },
    { at: to, outline: scaled(SHELL, size * 0.97) },
  ])

const deck = lying([
  { at: -3.6, outline: symmetric([[1.3, 2.2], [1.9, 2], [2.3, 1.4]]) },
  { at: -2.9, outline: symmetric([[1.5, 2.74], [2.1, 2.4], [2.5, 1.4]]) },
  { at: 10.4, outline: symmetric([[1.6, 2.8], [2.3, 2.45], [2.7, 1.4]]) },
])

const house = lying([
  { at: -0.4, outline: symmetric([[0.9, 3.1], [1.3, 2.9], [1.6, 2.6]]) },
  { at: 1, outline: symmetric([[1.1, 4], [1.6, 3.7], [1.9, 2.6]]) },
  { at: 8.6, outline: symmetric([[1.3, 4.1], [1.8, 3.8], [2.1, 2.6]]) },
  { at: 9.6, outline: symmetric([[1, 3.5], [1.4, 3.3], [1.8, 2.6]]) },
])

/** The tower stands to starboard, because the port side belongs to the antennas. */
const ASIDE = 0.75
const tower = lying([
  { at: 2.2, outline: symmetric([[0.5, 5.7], [0.8, 5.5], [1, 3.8]]), shift: [ASIDE, 0] },
  { at: 3.2, outline: symmetric([[0.6, 6.3], [0.95, 6], [1.15, 3.8]]), shift: [ASIDE, 0] },
  { at: 6, outline: symmetric([[0.6, 6.2], [0.95, 5.9], [1.2, 3.8]]), shift: [ASIDE, 0] },
  { at: 7.4, outline: symmetric([[0.4, 4.8], [0.7, 4.6], [1.1, 3.8]]), shift: [ASIDE, 0] },
])

const HEAD = symmetric([[1.5, 7.3], [2.5, 6.95], [2.75, 6.6], [2.5, 6.25], [1.1, 5.95]])
const head = lying([
  { at: 1.3, outline: symmetric([[1.2, 6.8], [1.9, 6.7], [2, 6.5], [1.9, 6.3], [0.9, 6.15]]), shift: [ASIDE, 0] },
  { at: 2.3, outline: HEAD, shift: [ASIDE, 0] },
  { at: 4.8, outline: HEAD, shift: [ASIDE, 0] },
  { at: 6.2, outline: symmetric([[1, 7], [1.6, 6.75], [1.75, 6.5], [1.6, 6.3], [0.8, 6.05]]), shift: [ASIDE, 0] },
])

const STERN = symmetric([[2.4, 3], [4.2, 2], [5.1, 0.7], [5.1, -1], [3.7, -2.6], [1.6, -3.1]])
const stern = lying([
  { at: 9.2, outline: scaled(STERN, 0.82, 0.84) },
  { at: 10.4, outline: STERN },
  { at: 14.6, outline: scaled(STERN, 1.04) },
  { at: 16, outline: scaled(STERN, 0.93) },
])

const POD: Corner[] = [[3.9, 1.05], [5, 1.24], [5.8, 0.7], [5.8, -0.5], [5, -1.15], [3.9, -1.1]]
const pod = lying([
  { at: -3.6, outline: scaled(POD, 0.7, 0.42, [1.3, 0]) },
  { at: -1.4, outline: POD },
  { at: 5.4, outline: POD },
  { at: 7.4, outline: scaled(POD, 0.8, 0.62, [0.8, 0]) },
])

const keel = lying([
  { at: 0.9, outline: symmetric([[0.55, -2.6], [0.42, -2.9], [0.2, -3.1]]) },
  { at: 4.6, outline: symmetric([[0.6, -2.6], [0.5, -4.6], [0.2, -5.4]]) },
  { at: 10, outline: symmetric([[0.6, -2.6], [0.5, -4.2], [0.2, -4.9]]) },
  { at: 12.6, outline: symmetric([[0.45, -2.6], [0.3, -3.3], [0.14, -3.6]]) },
])

/** One jaw of the bow, built on the right side. Its inner wall carries a rail of the cannon. */
function buildJaw(tip: number, seed: number): HullBox {
  const ship: HullBox = new Assembly<HullLayer>()
  const FULL: Corner[] = [[0.8, 1.35], [1.9, 1.25], [3, 0.55], [3, -0.7], [2, -1.75], [0.8, -2.1]]
  const jaw = lying([
    { at: tip, outline: [[0.95, 0.2], [1.3, 0.15], [1.7, -0.15], [1.7, -0.6], [1.3, -1], [0.95, -1.05]] },
    { at: tip + 1.6, outline: [[0.85, 0.75], [1.55, 0.65], [2.2, 0.15], [2.2, -0.65], [1.55, -1.3], [0.85, -1.45]] },
    { at: tip + 5.5, outline: scaled(FULL, 0.93, 0.92, [0.06, 0]) },
    { at: -7.4, outline: FULL },
  ])
  ship.add('works', jaw.core(tip + 0.1, -7.2, 0.1, 10), { color: TONE.gunmetal })
  const nose = tip + 2.3
  coat(ship, jaw, [tip, -7.6], [0, 1], { size: 2.6, slant: 0.7, seed, lift: [0.1, 0.22], swatch: tipped(nose, mostly('main', 'second', 0.24)) })
  coat(ship, jaw, [tip, -7.6], [3], { size: 2.8, slant: -0.6, seed: seed + 5, swatch: tipped(nose, mostly('main', 'dark', 0.22, 0.06)) })
  coat(ship, jaw, [tip + 0.4, -7.6], [4], { size: 3.2, seed: seed + 7, swatch: mostly('second', 'dark', 0.4, 0.1) })
  // The flank stays open in the middle and shows decks behind the armor.
  plating(ship, jaw, { side: 2, along: [tip, tip + 4.4], size: 2, seed: seed + 9, slant: 0.4, swatch: tipped(nose, mostly('main', 'second', 0.3)) })
  plating(ship, jaw, { side: 2, along: [tip + 4.9, -7.6], across: [0.1, 0.9], size: 6, calm: 1, seed: seed + 11, busy: 0, lift: [0.03, 0.06], layer: 'decks', swatch: () => 'second' })
  addStrip(ship, jaw, { side: 5, across: 0.62, along: [tip + 0.5, -7.6], width: 0.14, lift: 0.03 })
  addStrip(ship, jaw, { side: 5, across: 0.3, along: [tip + 1.5, -7.6], width: 0.06, lift: 0.03 })
  ship.add('metal', evenly(tip + 1.4, -8.4, 6).map((z) => block(0.36, 2, 0.34, 0.05).translate(0.72, -0.35, z)), { color: TONE.graphite })
  ship.add('metal', [pipe([at(2.1, -1.95, tip + 4), at(2.3, -2.02, -12), at(2.5, -2.2, -8), at(2.7, -2.4, -5)], 0.07)], { color: TONE.copper })
  ship.add('glow', block(0.12, 0.3, 0.1, 0.02).translate(1.32, -0.4, tip - 0.02), { color: LAMP.drive })
  return ship
}

function addCannon(ship: HullBox): void {
  ship.add('metal', turned([[-14.6, 0.3], [-14.4, 0.42], [-13.7, 0.42], [-13.5, 0.3], [-7, 0.34], [-6, 0.6]], 18), { color: TONE.gunmetal })
  for (const z of evenly(-13, -7.6, 9)) ship.add('metal', hoop([[z, 0.34], [z, 0.58], [z + 0.26, 0.58], [z + 0.26, 0.34]], 18), { color: z % 2 > 1 ? TONE.titanium : TONE.steel })
  for (const z of evenly(-12.7, -8, 8)) ship.add('glow', hoop([[z, 0.33], [z, 0.42], [z + 0.12, 0.42], [z + 0.12, 0.33]], 18), { color: LAMP.drive })
  ship.add('glow', turned([[-14.66, 0.02], [-14.62, 0.28], [-14.5, 0.28]], 18), { color: '#dff2ff' })
}

function addFlank(ship: HullBox): void {
  // Behind the shells the body is bare: machinery above, cabins below.
  plating(ship, main, { side: 2, along: [-8.6, 9.6], across: [0.42, 0.98], size: 9, calm: 1, busy: 0, seed: 3, lift: [0.05, 0.08], layer: 'decks', swatch: () => 'dark', mirrored: true })
  coat(ship, main, [-8.8, 9.8], [3], { size: 3, slant: 0.9, seed: 31, lift: [0.12, 0.3], swatch: mostly('main', 'second', 0.3, 0.05), mirrored: true })
  coat(ship, main, [-8.6, 9.6], [4], { size: 3.4, slant: 0.5, seed: 47, swatch: mostly('second', 'dark', 0.36, 0.12), mirrored: true })
  plating(ship, main, { side: 5, along: [-8.4, 0], size: 2.8, seed: 53, swatch: mostly('dark', 'second', 0.3, 0.2) })
  const pieces = [[-9.2, -4.4, 0.93], [-4, 1.6, 1], [2.1, 9.4, 1.03]] as const
  pieces.forEach(([from, to, size], i) => {
    const armor = shell(from, to, size)
    ship.add('metal', armor.core(from + 0.05, to - 0.05, 0.02, 4), { color: TONE.graphite, mirrored: true })
    coat(ship, armor, [from, to], [0, 1], { size: 2.5, slant: i === 1 ? 0.9 : 0.5, seed: 61 + i * 9, lift: [0.1, 0.28], swatch: mostly('main', 'second', 0.22, 0.03), mirrored: true })
    plating(ship, armor, { side: 2, along: [from, to], size: 3, busy: 0, lift: [0.05, 0.08], seed: 71 + i, swatch: () => 'second', mirrored: true })
  })
  plating(ship, main, { side: 11, along: [-9, -4], size: 1.9, seed: 83, swatch: mostly('second', 'dark', 0.4, 0.1) })
  for (const y of [-0.32, -0.12]) ship.add('metal', pipe([at(4.05, y, -7), at(4.32, y, -2), at(4.34, y, 4), at(4.4, y, 9)], 0.055), { color: y < -0.2 ? TONE.copper : TONE.steel, mirrored: true })
}

function addDecks(ship: HullBox): void {
  ship.add('works', deck.core(-3.5, 10.3, 0.08, 6), { color: TONE.gunmetal })
  coat(ship, deck, [-3.6, 10.3], [0, 1], { size: 2.4, slant: 0.3, seed: 91, swatch: mostly('main', 'second', 0.3, 0.05), mirrored: true })
  plating(ship, deck, { side: 5, along: [-3.4, -0.4], size: 3.4, busy: 0, seed: 95, swatch: () => 'second' })
  ship.add('works', house.core(-0.3, 9.5, 0.06, 8), { color: TONE.gunmetal })
  coat(ship, house, [1, 8.6], [1], { size: 8, calm: 1, busy: 0, seed: 97, lift: [0.04, 0.06], layer: 'decks', swatch: () => 'main', mirrored: true })
  coat(ship, house, [-0.3, 9.4], [0], { size: 2, seed: 101, swatch: mostly('main', 'accent', 0.12, 0.06), mirrored: true })
  plating(ship, house, { side: 5, along: [0.8, 9], size: 2.2, seed: 103, swatch: mostly('second', 'dark', 0.4, 0.12) })
  // Hatches of the missile silos
  for (const z of [7, 7.75, 8.5]) for (const x of [-1, -0.4]) {
    ship.add('metal', block(0.5, 0.16, 0.62, 0.05).translate(x, 4.2, z), { color: TONE.graphite })
    ship.add('paint', block(0.38, 0.08, 0.48, 0.03).translate(x, 4.3, z), { swatch: SWATCH.accent })
  }
}

function addTower(ship: HullBox): void {
  ship.add('works', tower.core(2.3, 7.3, 0.05, 6), { color: TONE.steel })
  coat(ship, tower, [2.2, 7.3], [1, 3], { size: 5, calm: 1, busy: 0, seed: 111, lift: [0.05, 0.08], layer: 'decks', swatch: () => 'main' })
  coat(ship, tower, [2.2, 7.3], [0, 4], { size: 1.6, seed: 113, swatch: mostly('main', 'second', 0.4) })
  ship.add('works', head.core(1.4, 6.1, 0.05, 6), { color: TONE.gunmetal })
  coat(ship, head, [1.9, 6.2], [0, 8], { size: 1.7, seed: 117, slant: 0.4, swatch: mostly('main', 'second', 0.2) })
  coat(ship, head, [1.9, 6.2], [1, 7], { size: 2.4, seed: 119, busy: 0, swatch: mostly('main', 'accent', 0.3) })
  coat(ship, head, [1.9, 6.2], [2, 3, 5, 6], { size: 1.9, seed: 121, busy: 0, swatch: mostly('second', 'dark', 0.4) })
  plating(ship, head, { side: 9, along: [1.6, 6], size: 1.5, seed: 125, swatch: mostly('main', 'second', 0.5) })
  // The bridge itself: one band of glass across the whole front
  for (const x of evenly(-1.7, 1.7, 13)) ship.add('glow', block(0.2, 0.2, 0.05, 0.01).translate(ASIDE + x, 6.5 + Math.abs(x) * -0.01, 1.24 + Math.abs(x) * 0.02), { color: LAMP.cabin })
  ship.add('metal', block(3.9, 0.1, 0.5, 0.03).translate(ASIDE, 6.7, 1.3), { color: TONE.graphite })
  for (const side of [2, 6]) addWindows(ship, head, { side, across: 0.5, along: [2.2, 5.4], step: 0.24, size: [0.13, 0.12], lift: 0.2 })
  addDish(ship, at(ASIDE + 0.6, 7.3, 4.6), 0.62, at(0.5, 0.5, -1))
  addMast(ship, at(ASIDE - 0.5, 7.2, 5.2), 3.4)
  addMast(ship, at(-1.1, 4, 5.4), 5, { bars: 4, width: 0.07 })
  addMast(ship, at(-1.35, 4, 3.6), 2.8, { bars: 2 })
  addDish(ship, at(-0.7, 4, 2.4), 0.5, at(-1, 0.4, -0.4))
  for (const [x, color] of [[ASIDE + 2.85, LAMP.starboard], [ASIDE - 2.85, LAMP.port]] as const) ship.add('glow', block(0.1, 0.1, 0.3, 0.02).translate(x, 6.6, 3.4), { color })
}

function addPods(ship: HullBox): void {
  ship.add('works', pod.core(-3.5, 7.3, 0.08, 8), { color: TONE.gunmetal, mirrored: true })
  coat(ship, pod, [-3.6, 7.4], [0, 1], { size: 2.4, slant: 0.5, seed: 131, swatch: tipped(-2, mostly('main', 'second', 0.25)), mirrored: true })
  coat(ship, pod, [-3.6, 7.4], [3], { size: 2.6, slant: -0.5, seed: 137, swatch: mostly('main', 'dark', 0.3, 0.06), mirrored: true })
  const starboard: HullBox = new Assembly<HullLayer>()
  plating(starboard, pod, { side: 2, along: [-3.6, 7.4], size: 2.2, slant: 0.4, seed: 141, swatch: mostly('main', 'second', 0.3, 0.05) })
  // On the port side the pod is a hangar. A curtain of force keeps the air in.
  const port: HullBox = new Assembly<HullLayer>()
  plating(port, pod, { side: 2, along: [-3.6, -0.7], size: 2.2, seed: 143, swatch: mostly('main', 'accent', 0.2) })
  plating(port, pod, { side: 2, along: [4.5, 7.4], size: 2.2, seed: 149, swatch: mostly('main', 'second', 0.3) })
  port.add('glow', block(0.03, 0.82, 4.6, 0.01).translate(5.66, 0.1, 1.9), { color: '#4a94e0' })
  port.add('metal', [block(0.34, 0.16, 5.3, 0.04).translate(5.86, 0.62, 1.9), block(0.34, 0.16, 5.3, 0.04).translate(5.86, -0.42, 1.9)], { color: TONE.graphite })
  port.add('metal', [-0.65, 4.45].map((z) => block(0.36, 1.1, 0.2, 0.04).translate(5.86, 0.1, z)), { color: TONE.graphite })
  port.add('paint', block(1.1, 0.08, 4.4, 0.03, 0.96).translate(6.3, -0.52, 1.9), { swatch: SWATCH.dark })
  port.add('glow', evenly(-0.1, 3.9, 6).map((z) => block(0.06, 0.03, 0.12, 0.005).translate(6.7, -0.46, z)), { color: '#ffb45e' })
  ship.join(starboard).join(port.mirror())
}

function addStern(model: HullModel): void {
  const { ship } = model
  ship.add('works', stern.core(9.3, 15.9, 0.1, 8), { color: TONE.gunmetal })
  coat(ship, stern, [9.4, 16], [0, 1], { size: 2.7, slant: 0.6, seed: 151, lift: [0.14, 0.34], swatch: mostly('main', 'second', 0.24, 0.03), mirrored: true })
  coat(ship, stern, [9.4, 16], [2], { size: 2.4, slant: 0.4, seed: 157, lift: [0.14, 0.3], swatch: mostly('main', 'accent', 0.25), mirrored: true })
  coat(ship, stern, [9.4, 16], [3, 4], { size: 2.8, slant: -0.5, seed: 163, swatch: mostly('second', 'dark', 0.34, 0.08), mirrored: true })
  plating(ship, stern, { side: 11, along: [10.4, 13], size: 2.2, seed: 173, swatch: mostly('second', 'dark', 0.4, 0.1) })
  plating(ship, stern, { side: 5, along: [9.8, 15.8], size: 2.6, seed: 179, swatch: mostly('dark', 'second', 0.3, 0.15) })
  // Radiators
  ship.add('metal', evenly(-1.8, 1.8, 9).map((x) => block(0.07, 1, 2.6, 0.02, 0.8).translate(x, 3.4, 14.4)), { color: TONE.steel })
  ship.add('glow', evenly(-1.6, 1.6, 8).map((x) => block(0.05, 0.05, 2.2, 0.01).translate(x, 3.08, 14.4)), { color: '#c8662e' })
  ship.add('metal', turned([[15.8, 4.4], [16.05, 4.1], [16.05, 0.2]], 24).scale(1, 0.62, 1), { color: TONE.soot })
  addSeat(model, at(2.95, 0, 16.1), 1.42, { mirrored: true, sides: 16 })
  addSeat(model, at(0, 1.05, 16.1), 0.78, { sides: 12 })
  addSeat(model, at(0, -1.15, 16.1), 0.78, { sides: 12 })
  for (const [x, y] of [[1.32, 1.7], [1.32, -1.75]] as const) addNozzle(model, at(x, y, 16.05), 0.36, { mirrored: true, sides: 8, cowl: false })
}

function addKeel(ship: HullBox): void {
  ship.add('works', keel.core(1, 12.5, 0.05, 8), { color: TONE.gunmetal })
  plating(ship, keel, { side: 0, along: [1, 12.6], size: 2.4, slant: 1, seed: 181, busy: 0.2, swatch: mostly('main', 'second', 0.35, 0.05), mirrored: true })
  plating(ship, keel, { side: 1, along: [1, 12.6], size: 2.6, busy: 0, seed: 187, swatch: tipped(3.4, mostly('second', 'dark', 0.4)), mirrored: true })
  ship.add('glow', block(0.12, 0.12, 0.4, 0.02).translate(0, -5.5, 5), { color: LAMP.port })
  ship.add('metal', [beam(at(0, -2.7, 2), at(1.9, -2.2, 0.4), 0.16, 0.16), beam(at(0, -2.9, 9), at(2.6, -2.4, 11), 0.2, 0.2)], { color: TONE.steel, mirrored: true })
}

export function buildIronclad(): HullModel {
  const model = createModel()
  const { ship } = model
  ship.join(buildJaw(-17.2, 11)).join(buildJaw(-20.2, 211).mirror())
  addCannon(ship)
  ship.add('works', main.core(-9.4, 10.9, 0.14, 14), { color: TONE.gunmetal })
  addFlank(ship)
  addDecks(ship)
  addTower(ship)
  addPods(ship)
  addKeel(ship)
  addStern(model)
  for (const { place, size } of turretPlaces(SHIPS.ironclad.hardpoints)) turretFoot(ship, place, size)
  return model
}
