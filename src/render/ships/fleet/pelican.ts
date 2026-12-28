import { addDish, addMast, addNozzle, addWindows, at, coat, createModel, type HullBox, type HullModel, LAMP, mostly } from '../hulls/fittings.ts'
import { evenly } from '../kit/cladding.ts'
import { type Corner, lying, regular, scaled, symmetric } from '../kit/hull.ts'
import { beam, block, hoop, pipe, turned } from '../kit/parts.ts'
import { plating, SWATCH } from '../kit/plating.ts'
import { TONE } from '../kit/tones.ts'

// The freighter is a train: a tug with its engines held far out, so that the flames pass by
// the cargo, and behind it whatever somebody wants to have carried. Over a hundred meters.

const CAB: Corner[] = symmetric([[3.4, 5.6], [6, 3.8], [6.2, -2.4], [3.8, -4.8]])
const cab = lying([
  { at: -55, outline: scaled(CAB, 0.62, 0.42, [0, -0.9]) },
  { at: -51.6, outline: scaled(CAB, 0.94, 0.92) },
  { at: -45, outline: scaled(CAB, 1.06, 1.14) },
  { at: -35, outline: CAB },
  { at: -33.6, outline: scaled(CAB, 0.84) },
])
const POD_AT: Corner = [10.6, 1]
const pod = lying([
  { at: -48, outline: scaled(regular(8, 2.2), 1), shift: POD_AT },
  { at: -46, outline: regular(8, 2.7), shift: POD_AT },
  { at: -34, outline: regular(8, 2.8), shift: POD_AT },
  { at: -31.4, outline: regular(8, 2.3), shift: POD_AT },
])
const caboose = lying([
  { at: 45, outline: scaled(CAB, 0.8, 0.86) },
  { at: 47, outline: scaled(CAB, 0.96) },
  { at: 53, outline: scaled(CAB, 0.9) },
  { at: 55.4, outline: scaled(CAB, 0.66, 0.7) },
])

/** Every bay holds four containers around the spine, only the middle one a tank. */
const BAY = 14.8
const FIRST = -31.6
const BOX = { width: 7.2, height: 6.8, length: 13 }
const TONES = [SWATCH.main, SWATCH.accent, SWATCH.second, SWATCH.main, SWATCH.dark, SWATCH.second, SWATCH.accent]

export const PELICAN_BEACONS = [at(0, 8.8, -42), at(0, -7.4, 0), at(0, 8, 50)]

export function buildPelican(): HullModel {
  const model = createModel()
  addCab(model.ship)
  addPods(model)
  addSpine(model.ship)
  addCargo(model.ship)
  addCaboose(model.ship)
  return model
}

function addCab(ship: HullBox): void {
  ship.add('works', cab.core(-54.8, -33.8, 0.1, 12), { color: TONE.gunmetal })
  coat(ship, cab, [-51.4, -33.8], [0, 1], { size: 3.6, slant: 0.4, busy: 0.4, seed: 3, lift: [0.12, 0.26], swatch: mostly('main', 'second', 0.18, 0.02), mirrored: true })
  coat(ship, cab, [-54.8, -33.8], [2], { size: 4, busy: 0.3, seed: 23, swatch: mostly('second', 'dark', 0.3), mirrored: true })
  plating(ship, cab, { side: 7, along: [-49, -34], size: 4, busy: 0.6, seed: 31, swatch: mostly('main', 'accent', 0.25) })
  plating(ship, cab, { side: 3, along: [-54, -34], size: 4, busy: 0.4, seed: 33, swatch: mostly('dark', 'second', 0.4, 0.1) })
  coat(ship, cab, [-54.9, -51.6], [0, 1], { size: 3, busy: 0, seed: 37, swatch: () => 'accent', mirrored: true })
  // Three rows of windows: the crew lives here for months
  for (const across of [0.2, 0.42, 0.64]) addWindows(ship, cab, { side: 1, across, along: [-49.6, -35], step: 1.3, size: [0.6, 0.36], lift: 0.3, asleep: 0.4, fitting: { mirrored: true } })
  ship.add('glow', evenly(-2.8, 2.8, 7).map((x) => block(0.66, 0.9, 0.3, 0.06).rotateX(-0.5).translate(x, 4.5, -51.9 + Math.abs(x) * 0.1)), { color: LAMP.cabin })
  ship.add('metal', block(7.4, 0.4, 1.6, 0.08).translate(0, 5.6, -51.6), { color: TONE.graphite })
  ship.add('glow', block(0.7, 0.7, 0.3, 0.1).translate(2.4, -1.4, -55.1), { color: '#eaf4ff', mirrored: true })
  addMast(ship, at(1.8, 6.4, -41), 7, { bars: 4, width: 0.14 })
  addDish(ship, at(-1.8, 6.2, -38.6), 1.5, at(-0.4, 0.8, -0.6))
}

function addPods(model: HullModel): void {
  const { ship } = model
  ship.add('works', pod.core(-47.8, -31.6, 0.1, 8), { color: TONE.gunmetal, mirrored: true })
  for (let side = 0; side < 8; side++) plating(ship, pod, { side, along: [-46, -33], size: 5, busy: 0.3, seed: 51 + side, lift: [0.1, 0.24], swatch: side % 4 === 0 ? () => 'accent' : mostly('main', 'second', 0.3), mirrored: true })
  ship.add('metal', hoop([[-48.6, 1.5], [-48.9, 2.3], [-46.2, 2.9], [-46, 2.4]], 20).translate(...POD_AT, 0), { color: TONE.titanium, mirrored: true })
  ship.add('glow', turned([[-47.4, 0.1], [-47.2, 1.5]], 18).translate(...POD_AT, 0), { color: LAMP.drive, mirrored: true })
  ship.add('metal', [beam(at(5.6, 2.4, -43), at(8.4, 1.6, -42), 1, 2.6), beam(at(5.6, 1.6, -37), at(8.4, 1.2, -37), 1, 2.2), beam(at(5.4, -2, -40), at(8.6, 0, -40), 0.6, 0.9)], { color: TONE.graphite, mirrored: true })
  addNozzle(model, at(POD_AT[0], POD_AT[1], -30.4), 2.1, { sides: 14, mirrored: true })
}

function addSpine(ship: HullBox): void {
  ship.add('works', block(1.5, 1.5, 80, 0.1).translate(0, 0, 5.6), { color: TONE.steel })
  for (let i = 0; i <= 5; i++) {
    const z = FIRST + BAY * i
    // A frame between two bays holds the containers at their corners
    ship.add('paint', [block(16.6, 0.9, 1.1, 0.1).translate(0, 7.7, z), block(16.6, 0.9, 1.1, 0.1).translate(0, -7.7, z), block(0.9, 14.6, 1.1, 0.1).translate(7.9, 0, z), block(0.9, 14.6, 1.1, 0.1).translate(-7.9, 0, z)], { swatch: SWATCH.main })
    ship.add('metal', [beam(at(0.6, 0.6, z), at(7.7, 7.4, z), 0.8, 0.8), beam(at(0.6, -0.6, z), at(7.7, -7.4, z), 0.8, 0.8)], { color: TONE.graphite, mirrored: true })
    ship.add('glow', block(0.4, 0.4, 0.4, 0.05).translate(8.5, 0, z), { color: i % 2 ? LAMP.cabin : LAMP.drive, mirrored: true })
  }
  ship.add('metal', [pipe([at(0.4, 1, -34), at(0.7, 1.2, 0), at(0.3, 1, 45)], 0.22), pipe([at(-0.6, -1, -34), at(-0.3, -1.3, 10), at(-0.6, -1, 45)], 0.3)], { color: TONE.copper })
}

function addCargo(ship: HullBox): void {
  for (let bay = 0; bay < 5; bay++) {
    const z = FIRST + BAY * (bay + 0.5)
    if (bay === 2) {
      addTank(ship, z)
      continue
    }
    for (const [i, [x, y]] of ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).entries()) addBox(ship, at(x * 3.95, y * 3.75, z), TONES[(bay * 3 + i) % TONES.length])
  }
}

function addBox(ship: HullBox, { x, y, z }: ReturnType<typeof at>, swatch: number): void {
  const { width, height, length } = BOX
  const paint = (part: ReturnType<typeof block>) => ship.add('paint', part.translate(x, y, z), { swatch })
  paint(block(width - 0.3, height - 0.3, length, 0.12))
  for (const end of [-1, 1]) paint(block(width, height, 0.7, 0.1).translate(0, 0, end * (length / 2 - 0.35)))
  for (const rib of evenly(-length / 2 + 1.4, length / 2 - 1.4, 7)) paint(block(width - 0.08, height - 0.08, 0.5, 0.1).translate(0, 0, rib))
}

function addTank(ship: HullBox, z: number): void {
  const ball = evenly(0, Math.PI, 14).map((a) => [-Math.cos(a) * 6.9, Math.max(0.05, Math.sin(a) * 6.9)] as const)
  ship.add('paint', turned(ball, 28).translate(0, 0, z), { swatch: SWATCH.main })
  ship.add('metal', hoop([[-0.5, 6.7], [-0.5, 7.3], [0.5, 7.3], [0.5, 6.7]], 28).translate(0, 0, z), { color: TONE.graphite })
  ship.add('paint', hoop([[1.4, 6.5], [1.4, 6.95], [2.2, 6.8], [2.2, 6.3]], 28).translate(0, 0, z), { swatch: SWATCH.accent })
}

function addCaboose(ship: HullBox): void {
  ship.add('works', caboose.core(45.2, 55.2, 0.1, 6), { color: TONE.gunmetal })
  coat(ship, caboose, [45.2, 55.2], [0, 1, 2], { size: 3.4, busy: 0.4, seed: 71, swatch: mostly('main', 'second', 0.25), mirrored: true })
  plating(ship, caboose, { side: 7, along: [45.4, 55], size: 4, seed: 77, swatch: () => 'accent' })
  plating(ship, caboose, { side: 3, along: [45.4, 55], size: 4, seed: 79, swatch: () => 'second' })
  addWindows(ship, caboose, { side: 1, across: 0.5, along: [46, 54], step: 1.2, size: [0.6, 0.4], lift: 0.3, asleep: 0.3, fitting: { mirrored: true } })
  ship.add('glow', block(1.2, 0.5, 0.3, 0.06).translate(2.2, 0.6, 55.5), { color: LAMP.port, mirrored: true })
  addDish(ship, at(1, 4.6, 51), 1.1, at(0.2, 0.7, 0.7))
}
