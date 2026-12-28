import { addMast, addNozzle, addWindows, at, createModel, type HullBox, type HullModel, planted } from '../hulls/fittings.ts'
import { evenly } from '../kit/cladding.ts'
import { type Corner, lying, scaled, symmetric } from '../kit/hull.ts'
import { beam, block, gunBarrel, turned } from '../kit/parts.ts'
import { plating, SWATCH } from '../kit/plating.ts'
import { splinters, type Strata, strata } from '../kit/strata.ts'
import { TONE } from '../kit/tones.ts'

// The heavy ship of Mara. A deck wide enough to forge others on, a horn to ram them with, and
// between the deck and the foot nothing but the fire that keeps all of it going.

const TOP: Corner[] = symmetric([[10, 9.8], [15, 8.2], [15, 5.4], [9, 3]])
const top = lying([
  { at: -42, outline: symmetric([[0.5, 7.6], [1.2, 6.9], [1.2, 6.2], [0.6, 5.6]]) },
  { at: -30, outline: symmetric([[2.6, 9], [4.6, 7.9], [4.6, 5.5], [2.4, 3.6]]) },
  { at: -19, outline: symmetric([[5.4, 9.6], [8.4, 8.2], [8.4, 5.2], [5, 2.8]]) },
  { at: -16, outline: scaled(TOP, 0.94, 0.98) },
  { at: 18, outline: TOP },
  { at: 23, outline: scaled(TOP, 0.84, 0.94) },
])
const FOOT: Corner[] = symmetric([[8, -4.8], [12.6, -6.6], [12.6, -9.4], [8.6, -11]])
const foot = lying([
  { at: -19, outline: scaled(FOOT, 0.7, 1, [0, 0.4]) },
  { at: -15, outline: FOOT },
  { at: 20, outline: scaled(FOOT, 1.04) },
  { at: 24, outline: scaled(FOOT, 0.86) },
])
const WAIST: Corner[] = symmetric([[6.4, 4], [4.4, 0], [6.4, -5]])
const waist = lying([
  { at: -14, outline: scaled(WAIST, 0.8, 1) },
  { at: 20, outline: WAIST },
  { at: 28, outline: scaled(WAIST, 0.94) },
])

const forged: Strata['swatch'] = ({ layer, dice }) => {
  const roll = dice()
  return roll < 0.22 ? 'dark' : roll < 0.46 ? 'second' : roll < 0.52 && layer > 0 ? 'accent' : 'main'
}

export function buildAnvil(): HullModel {
  const model = createModel()
  addTop(model.ship)
  addWaist(model.ship)
  addFoot(model.ship)
  addBatteries(model.ship)
  addStern(model)
  return model
}

function addTop(ship: HullBox): void {
  ship.add('works', top.core(-41.6, 22.8, 0.2, 18), { color: TONE.gunmetal })
  for (const [side, rows, seed] of [[0, 2, 3], [1, 1, 5], [2, 2, 7]] as const) strata(ship, top, { side, along: [-41, 22.8], rows, layers: 2, length: [3, 14], lift: [0.16, 0.3], cover: 0.92, seed, swatch: forged, mirrored: true })
  strata(ship, top, { side: 7, along: [-41, 22.8], rows: 5, layers: 2, length: [4, 18], lift: [0.16, 0.28], cover: 0.94, seed: 11, swatch: forged })
  strata(ship, top, { side: 3, along: [-41, -14], rows: 2, layers: 1, length: [4, 12], lift: [0.16, 0.28], seed: 13, swatch: () => 'dark' })
  splinters(ship, top, { side: 1, across: 0.5, along: [-16, 22], count: 14, size: [0.9, 10], seed: 17, fitting: { swatch: SWATCH.second, mirrored: true } })
  // The horn is painted for the occasion
  for (const side of [0, 1, 2]) plating(ship, top, { side, along: [-41.8, -34], size: 3, busy: 0, seed: 19 + side, lift: [0.4, 0.56], swatch: () => 'accent', mirrored: true })
  addWindows(ship, top, { side: 1, across: 0.5, along: [-14, 20], step: 1.6, size: [0.7, 0.4], lift: 0.8, asleep: 0.5, fitting: { mirrored: true } })
}

function addWaist(ship: HullBox): void {
  ship.add('works', waist.core(-14, 28, 0.05, 10), { color: TONE.steel })
  // The fire behind the pillars
  ship.add('glow', [-1, 1].map((side) => block(0.5, 5.4, 30, 0.1).translate(side * 4.9, -0.5, 3)), { color: '#ff6a24' })
  ship.add('metal', evenly(-13, 19, 8).map((z) => beam(at(7.4, 4.4, z), at(7.4, -6, z), 1.5, 2)), { color: TONE.graphite, mirrored: true })
  ship.add('metal', [beam(at(6.2, 1.4, -13.6), at(6.2, 1.4, 19.6), 0.6, 0.6), beam(at(6.2, -2.4, -13.6), at(6.2, -2.4, 19.6), 0.6, 0.6)], { color: TONE.soot, mirrored: true })
  ship.add('glow', block(6, 2.6, 0.4, 0.1).translate(0, -0.6, -14.4), { color: '#8fd0ff' })
  ship.add('metal', evenly(-3, 3, 5).map((x) => block(0.4, 3.6, 0.8, 0.08).translate(x, -0.6, -14.6)), { color: TONE.soot })
}

function addFoot(ship: HullBox): void {
  ship.add('works', foot.core(-18.8, 23.8, 0.2, 10), { color: TONE.gunmetal })
  for (const [side, rows, seed] of [[0, 1, 31], [1, 2, 33], [2, 1, 35]] as const) strata(ship, foot, { side, along: [-18.8, 23.8], rows, layers: 2, length: [3, 13], lift: [0.16, 0.3], cover: 0.92, seed, swatch: forged, mirrored: true })
  strata(ship, foot, { side: 3, along: [-18.8, 23.8], rows: 4, layers: 1, length: [4, 14], lift: [0.16, 0.28], seed: 39, swatch: () => 'second' })
}

/** Four pairs of cannons in casemates, two on the deck and two on the foot. */
function addBatteries(ship: HullBox): void {
  for (const [x, y, z] of [[11, 11, -14], [11, -9.4, -21]] as const) {
    ship.add('paint', block(6, 3, 8, 0.3, 0.86).translate(x, y, z + 6), { swatch: SWATCH.main, mirrored: true })
    ship.add('paint', block(4.6, 0.8, 6, 0.2, 0.86).translate(x, y + 1.7, z + 6), { swatch: SWATCH.accent, mirrored: true })
    for (const aside of [-1.2, 1.2]) ship.add('metal', gunBarrel(9, 0.44, 5).map((part) => part.translate(x + aside, y, z - 5.6)), { color: TONE.steel, mirrored: true })
  }
}

function addStern(model: HullModel): void {
  const { ship } = model
  for (const [i, z] of evenly(8, 20, 3).entries()) for (const side of [-1, 1]) {
    const height = 6.4 + i * 0.7
    const lean = planted(at(0, Math.cos(0.3), Math.sin(0.3)), at(side * (3 + (i % 2)), 9.6, z))
    ship.add('works', turned([[0, 1.3], [height * 0.3, 0.95], [height * 0.86, 0.86], [height * 0.88, 1.14], [height, 1.1], [height, 0.76], [height * 0.9, 0.6]], 12).rotateX(-Math.PI / 2).applyMatrix4(lean), { color: TONE.steel })
    ship.add('glow', turned([[height * 0.93, 0.05], [height * 0.93, 0.7]], 12).rotateX(-Math.PI / 2).applyMatrix4(lean), { color: '#ff6a24' })
  }
  ship.add('metal', turned([[27.8, 5.6], [28.6, 5.2], [28.6, 0.2]], 20).scale(1.1, 0.86, 1).translate(0, -0.6, 0), { color: TONE.soot })
  addNozzle(model, at(0, -0.6, 29.4), 3.4, { sides: 18 })
  addNozzle(model, at(9, 6.2, 23.8), 1.7, { sides: 12, mirrored: true })
  addNozzle(model, at(8.4, -8.2, 24.6), 1.5, { sides: 12, mirrored: true })
  addMast(ship, at(-7, 9.8, 4), 8, { bars: 4, width: 0.14 })
  addMast(ship, at(6, 9.8, 12), 5, { bars: 2, width: 0.12 })
}
