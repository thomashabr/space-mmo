import { Matrix4 } from 'three'
import { addMast, addNozzle, at, coat, createModel, type HullBox, type HullModel, LAMP, mostly } from '../hulls/fittings.ts'
import { evenly } from '../kit/cladding.ts'
import { lying, regular, scaled, symmetric } from '../kit/hull.ts'
import { beam, block, gunBarrel, hoop, turned } from '../kit/parts.ts'
import { plating, SWATCH } from '../kit/plating.ts'
import { TONE } from '../kit/tones.ts'

// The patrol of the Flock is a flying lantern: two decks with a cold light burning between
// them. Traders look for that light the way sailors used to look for a lighthouse.

const SIDES = 12
/** Both decks are turned around the axis of the ship first and set upright afterwards, so along means up. */
const deck = (rows: readonly (readonly [height: number, radius: number])[]) => lying(rows.map(([height, radius]) => ({ at: height, outline: regular(SIDES, radius) })))
const upper = deck([[2.5, 6], [3.2, 11], [4.9, 11.6], [6.6, 8.6], [8.6, 4.2], [9.6, 2.2]])
const lower = deck([[-8.4, 1.5], [-6.6, 4.4], [-4.8, 7.4], [-3.4, 7.2], [-2.6, 5]])
/** Every plate exists on every second side. */
const COPIES = SIDES / 2
/** What was built along the course now stands up. */
const UPRIGHT = new Matrix4().makeRotationX(-Math.PI / 2)

const PROW = symmetric([[1.3, 1.5], [2.7, 0.7], [2.7, -0.9], [1.4, -1.7]])
const prow = lying([
  { at: -16.4, outline: scaled(PROW, 0.42, 0.5), shift: [0, 3.5] },
  { at: -13.6, outline: PROW, shift: [0, 3.9] },
  { at: -8, outline: scaled(PROW, 1.2), shift: [0, 4.1] },
])
const engines = lying([
  { at: 7, outline: scaled(PROW, 1.3), shift: [0, 4.1] },
  { at: 13, outline: scaled(PROW, 1.5, 1.35), shift: [0, 4.1] },
  { at: 14.8, outline: scaled(PROW, 1.3, 1.2), shift: [0, 4.1] },
])

export const KESTREL_BEACONS = [at(11.9, 4.1, 0), at(0, 11.6, 0), at(-11.9, 4.1, 0), at(0, -15, 0)]

export function buildKestrel(): HullModel {
  const model = createModel()
  const { ship } = model
  addDecks(ship)
  addLantern(ship)
  ship.transform(UPRIGHT)
  addProw(ship)
  addEngines(model)
  addMast(ship, at(0, 9.6, 0), 6, { bars: 3, width: 0.12 })
  addMast(ship, at(1.6, 8.6, 1.2), 3.4, { bars: 2, width: 0.09 })
  return model
}

function addDecks(ship: HullBox): void {
  ship.add('works', upper.core(2.6, 9.5, 0.14, 8), { color: TONE.gunmetal })
  ship.add('works', lower.core(-8.3, -2.7, 0.14, 6), { color: TONE.gunmetal })
  for (const side of [0, 1]) {
    const seed = 11 + side * 40
    coat(ship, upper, [5, 6.6], [side], { size: 4, busy: 0.3, seed, lift: [0.1, 0.24], swatch: () => 'main', copies: COPIES })
    coat(ship, upper, [6.7, 9.5], [side], { size: 3, busy: 0.4, seed: seed + 3, swatch: mostly('main', 'second', 0.4), copies: COPIES })
    // One band of windows around the widest place, and the color of the patrol below it
    plating(ship, upper, { side, along: [3.9, 4.9], size: 12, calm: 1, busy: 0, seed: seed + 5, lift: [0.05, 0.07], layer: 'decks', swatch: () => 'main', copies: COPIES })
    plating(ship, upper, { side, along: [3.2, 3.9], size: 12, calm: 1, busy: 0, seed: seed + 7, lift: [0.12, 0.16], swatch: () => 'accent', copies: COPIES })
    plating(ship, upper, { side, along: [2.6, 3.1], size: 6, busy: 0.2, seed: seed + 9, swatch: mostly('second', 'dark', 0.4), copies: COPIES })
    plating(ship, lower, { side, along: [-4.7, -3.5], size: 12, calm: 1, busy: 0, seed: seed + 11, lift: [0.1, 0.14], swatch: () => (side ? 'main' : 'accent'), copies: COPIES })
    coat(ship, lower, [-6.6, -4.9], [side], { size: 3.4, busy: 0.4, seed: seed + 13, swatch: mostly('main', 'second', 0.3), copies: COPIES })
    plating(ship, lower, { side, along: [-8.3, -6.7], size: 3, busy: 0.2, seed: seed + 15, swatch: mostly('second', 'dark', 0.3), copies: COPIES })
  }
  // Lamps all around, so that nobody can say they had not seen it
  ship.add('glow', block(0.5, 0.36, 0.5, 0.06).translate(0, 11.7, 4.1), { color: LAMP.drive, copies: SIDES })
  ship.add('metal', turned([[-15, 0.12], [-11.4, 0.2], [-11, 0.9], [-10.4, 0.9], [-10.2, 0.4], [-9, 0.5], [-8.2, 1.4]], 14), { color: TONE.steel })
  ship.add('glow', turned([[-15.4, 0.05], [-15.3, 0.26], [-15, 0.26], [-14.9, 0.05]], 10), { color: LAMP.drive })
}

/** The light itself, with everything that keeps the decks apart. */
function addLantern(ship: HullBox): void {
  const ball = evenly(0, Math.PI, 12).map((a) => [-Math.cos(a) * 2.1, Math.max(0.02, Math.sin(a) * 2.1)] as const)
  ship.add('glow', turned(ball, 20), { color: '#bfe2ff' })
  ship.add('metal', [-1.5, 0, 1.5].map((z) => hoop([[z - 0.12, 2.6], [z - 0.12, 2.9], [z + 0.12, 2.9], [z + 0.12, 2.6]], 24)), { color: TONE.titanium })
  ship.add('metal', block(0.18, 0.3, 5.2, 0.04).translate(0, 2.75, 0), { color: TONE.graphite, copies: 8 })
  ship.add('paint', block(0.9, 1.7, 5.8, 0.12).translate(0, 5.6, 0), { swatch: SWATCH.second, copies: 6 })
  ship.add('metal', beam(at(0, 5.4, -2.6), at(2.8, 4.6, 2.6), 0.18, 0.18), { color: TONE.steel, copies: 6 })
}

function addProw(ship: HullBox): void {
  ship.add('works', prow.core(-16.3, -8, 0.08, 6), { color: TONE.gunmetal })
  coat(ship, prow, [-16.4, -9], [0, 1, 2], { size: 2.4, slant: 0.4, busy: 0.3, seed: 131, swatch: mostly('main', 'second', 0.2), mirrored: true })
  plating(ship, prow, { side: 7, along: [-13.4, -9], size: 3, busy: 0.2, seed: 137, swatch: () => 'accent' })
  plating(ship, prow, { side: 3, along: [-16, -9], size: 3, busy: 0.2, seed: 139, swatch: () => 'second' })
  ship.add('glow', evenly(-0.9, 0.9, 5).map((x) => block(0.3, 0.42, 0.5, 0.04).translate(x, 4.9, -14.6 + Math.abs(x) * 0.2)), { color: LAMP.cabin })
  ship.add('metal', gunBarrel(5.4, 0.2, 5).map((part) => part.translate(2.9, 2.5, -17)), { color: TONE.steel, mirrored: true })
  ship.add('works', block(0.9, 1.1, 4.4, 0.1).translate(2.9, 2.6, -10.4), { color: TONE.gunmetal, mirrored: true })
}

function addEngines(model: HullModel): void {
  const { ship } = model
  ship.add('works', engines.core(7.2, 14.6, 0.08, 5), { color: TONE.gunmetal })
  coat(ship, engines, [9, 14.7], [0, 1, 2], { size: 2.6, slant: -0.3, busy: 0.4, seed: 151, swatch: mostly('main', 'second', 0.3), mirrored: true })
  plating(ship, engines, { side: 7, along: [9, 14.7], size: 3, seed: 157, swatch: () => 'main' })
  addNozzle(model, at(0, 4.2, 15.2), 1.5, { sides: 14 })
  addNozzle(model, at(2.8, 4, 15), 0.85, { sides: 10, mirrored: true })
}
