import { Matrix4 } from 'three'
import { addMast, addNozzle, addWindows, at, createModel, type HullBox, type HullModel, planted, type Tones } from '../hulls/fittings.ts'
import { evenly } from '../kit/cladding.ts'
import { type Corner, limbAlong, lying, scaled, symmetric } from '../kit/hull.ts'
import { beam, block, gunBarrel, hoop, pipe, turned } from '../kit/parts.ts'
import { plating, SWATCH } from '../kit/plating.ts'
import { splinters, type Strata, strata } from '../kit/strata.ts'
import { TONE } from '../kit/tones.ts'

// The heavy pirate: a hammer of armor across the whole bow, a mountain of engines behind,
// and between the two not much more than a few girders and all of the fuel.

/** One face of the hammer. Its outline is given as towards the bow, and up. */
const FACE: Corner[] = [[-6.6, 2.8], [2.6, 3.6], [6.6, 1.6], [6.6, -1.4], [2.6, -3.7], [-6.6, -2.9]]
const HALF = 23
const hammer = limbAlong([at(-HALF, 0, -27), at(-9, 0.6, -28.4), at(9, 0.6, -28.4), at(HALF, 0, -27)], at(0, 1, 0), (share) => scaled(FACE, 0.82 + 0.46 * Math.abs(share * 2 - 1) ** 1.6))

const NECK: Corner[] = symmetric([[1.5, 2.5], [2.6, 1.3], [2.6, -1.6], [1.4, -2.8]])
const neck = lying([
  { at: -23, outline: scaled(NECK, 1.1) },
  { at: -12, outline: NECK },
  { at: 12, outline: scaled(NECK, 1.16) },
])

const STERN: Corner[] = symmetric([[3.4, 9], [7.2, 6.2], [8.8, 0], [7.2, -6], [3, -8.6]])
const stern = lying([
  { at: 9, outline: scaled(STERN, 0.6) },
  { at: 13.4, outline: STERN },
  { at: 29, outline: scaled(STERN, 1.08) },
  { at: 33.6, outline: scaled(STERN, 0.9) },
])

const bridge = lying([
  { at: 11, outline: symmetric([[1.6, 11.6], [2.4, 10.8], [2.8, 7.6]]) },
  { at: 12.6, outline: symmetric([[2.4, 13.4], [3.4, 12.4], [3.6, 7.6]]) },
  { at: 17.6, outline: symmetric([[2.2, 13], [3.2, 12], [3.6, 7.6]]) },
])

const rusty: Strata['swatch'] = ({ layer, dice }) => {
  const roll = dice()
  return roll < 0.24 ? 'second' : roll < 0.4 ? 'dark' : roll < 0.45 && layer > 0 ? 'accent' : 'main'
}

export function buildCondor(): HullModel {
  const model = createModel()
  addHammer(model.ship)
  addNeck(model.ship)
  addStern(model)
  addBridge(model.ship)
  return model
}

/** Stripes for whoever still has time to read a warning. */
const hazard: Tones = ({ u }) => (Math.floor(u / 2.7) % 2 ? 'accent' : 'dark')

function addHammer(ship: HullBox): void {
  const wide = hammer.length
  ship.add('works', hammer.core(0.6, wide - 0.6, 0.3, 14), { color: TONE.gunmetal })
  for (const [side, rows, seed] of [[0, 3, 3], [4, 3, 5], [5, 2, 7]] as const) strata(ship, hammer, { side, along: [0.4, wide - 0.4], rows, layers: 2, length: [3, 13], lift: [0.16, 0.3], cover: 0.92, seed, swatch: rusty })
  for (const side of [1, 3]) plating(ship, hammer, { side, along: [0.4, wide - 0.4], size: 2.9, calm: 1, busy: 0.12, slant: 1.4, seed: 11 + side, lift: [0.18, 0.34], swatch: hazard })
  splinters(ship, hammer, { side: 0, across: 0.9, along: [3, wide - 3], count: 16, size: [0.7, 9], seed: 17, fitting: { swatch: SWATCH.second } })
  // Its faces are the oldest armor on the ship
  for (const side of [-1, 1]) {
    ship.add('paint', block(1.5, 9.6, 17, 0.3).translate(side * (HALF + 0.4), 0, -27), { swatch: SWATCH.accent })
    ship.add('paint', [block(1, 6.6, 6, 0.2).translate(side * (HALF + 1.5), 0.4, -31), block(1, 5.4, 6.4, 0.2).translate(side * (HALF + 1.4), -0.6, -23.4)], { swatch: SWATCH.dark })
    ship.add('metal', evenly(-34, -20, 5).map((z) => block(0.5, 1, 1, 0.1).translate(side * (HALF + 1.2), 4, z)), { color: TONE.titanium })
  }
  // The furnace breathes through the middle, cannons look out on both sides of it
  ship.add('glow', block(11, 1.5, 0.3, 0.05).translate(0, 0.7, -34.2), { color: '#8fd0ff' })
  ship.add('metal', evenly(-5.6, 5.6, 9).map((x) => block(0.42, 2.8, 0.8, 0.08).translate(x, 0.7, -34.3)), { color: TONE.graphite })
  for (const x of evenly(8.4, 19.6, 4)) {
    ship.add('metal', block(1.7, 1.7, 1.2, 0.14).translate(x, 0.2, -33.6 + (x - 8) * 0.03), { color: TONE.graphite, mirrored: true })
    ship.add('metal', gunBarrel(4.4, 0.3, 3).map((part) => part.translate(x, 0.2, -37.4 + (x - 8) * 0.03)), { color: TONE.steel, mirrored: true })
  }
}

function addNeck(ship: HullBox): void {
  ship.add('works', neck.core(-23, 12, 0.05, 10), { color: TONE.steel })
  for (const z of evenly(-19, 8, 5)) ship.add('metal', hoop([[z, 2.6], [z, 6.8], [z + 0.9, 6.8], [z + 0.9, 2.6]], 8).scale(1, 0.62, 1), { color: TONE.graphite })
  for (const [x, y] of [[4.4, 1.5], [4.4, -1.8]] as const) for (const z of [-12.6, 1.4]) {
    ship.add('paint', turned([[-5.6, 0.3], [-5, 1.1], [-3.8, 1.6], [3.8, 1.6], [5, 1.1], [5.6, 0.3]], 14).translate(x, y, z), { swatch: y > 0 ? SWATCH.main : SWATCH.second, mirrored: true })
  }
  ship.add('metal', [beam(at(6.4, 3, -22), at(6.6, 3.4, 11), 0.7, 0.9), beam(at(6.2, -3.4, -22), at(6.6, -4, 11), 0.6, 0.8), beam(at(6.4, 3, -8), at(6.4, -3.6, 4), 0.5, 0.5)], { color: TONE.gunmetal, mirrored: true })
  ship.add('metal', [pipe([at(1, 3, -22), at(1.6, 3.7, -8), at(0.8, 3.2, 10)], 0.3), pipe([at(-1.2, 3, -22), at(-0.4, 3.6, -4), at(-1.6, 3.4, 10)], 0.24)], { color: TONE.copper })
}

function addStern(model: HullModel): void {
  const { ship } = model
  ship.add('works', stern.core(9.4, 33.2, 0.3, 10), { color: TONE.gunmetal })
  for (const [side, rows, seed] of [[0, 2, 31], [1, 3, 33], [2, 3, 35], [3, 2, 37]] as const) strata(ship, stern, { side, along: [9.4, 33.4], rows, layers: 2, length: [3, 12], lift: [0.18, 0.34], cover: 0.9, seed, swatch: rusty, mirrored: true })
  for (const [side, seed] of [[4, 41], [9, 43]] as const) strata(ship, stern, { side, along: [9.4, 33.4], rows: 2, layers: 2, length: [3, 12], lift: [0.16, 0.3], cover: 0.9, seed, swatch: rusty })
  splinters(ship, stern, { side: 1, across: 0.96, along: [12, 32], count: 12, size: [0.8, 9], seed: 47, fitting: { swatch: SWATCH.main, mirrored: true } })
  for (const across of [0.3, 0.6]) addWindows(ship, stern, { side: 2, across, along: [14, 30], step: 1.6, size: [0.6, 0.36], lift: 0.9, asleep: 0.6, fitting: { mirrored: true } })
  for (const [i, z] of evenly(20, 31, 4).entries()) {
    const height = 7 + i * 0.8
    const lean = planted(at(0, Math.cos(0.32), Math.sin(0.32)), at(i % 2 ? 2.2 : -2.2, 8.4, z))
    ship.add('works', turned([[0, 1.5], [height * 0.3, 1.05], [height * 0.86, 0.95], [height * 0.88, 1.24], [height, 1.2], [height, 0.8], [height * 0.9, 0.7]], 12).rotateX(-Math.PI / 2).applyMatrix4(lean), { color: TONE.steel })
    ship.add('glow', turned([[height * 0.93, 0.05], [height * 0.93, 0.76]], 12).rotateX(-Math.PI / 2).applyMatrix4(lean), { color: '#ff6a24' })
  }
  ship.add('metal', turned([[33.2, 7.2], [33.8, 6.6], [33.8, 0.3]], 20).scale(1, 1.02, 1), { color: TONE.soot })
  addNozzle(model, at(0, 1.8, 34.6), 4.2, { sides: 20 })
  addNozzle(model, at(5.4, -4.2, 34), 2, { sides: 12, mirrored: true })
  addNozzle(model, at(0, -5.8, 34), 1.4, { sides: 10 })
}

function addBridge(ship: HullBox): void {
  ship.add('works', bridge.core(11.2, 17.4, 0.1, 5), { color: TONE.gunmetal })
  plating(ship, bridge, { side: 1, along: [11, 17.4], size: 3, seed: 51, swatch: () => 'main', mirrored: true })
  plating(ship, bridge, { side: 0, along: [11, 17.4], size: 3, seed: 53, swatch: () => 'second', mirrored: true })
  plating(ship, bridge, { side: 5, along: [11, 17.4], size: 3, seed: 55, swatch: () => 'main' })
  ship.add('glow', evenly(-1.8, 1.8, 6).map((x) => block(0.44, 0.5, 0.12, 0.03).applyMatrix4(new Matrix4().makeTranslation(x, 12, 11.5 + Math.abs(x) * 0.05))), { color: '#ffb46a' })
  ship.add('metal', block(6, 0.3, 1.4, 0.06).translate(0, 12.7, 11.4), { color: TONE.graphite })
  addMast(ship, at(1.4, 13.2, 15), 9, { bars: 4, width: 0.16 })
  addMast(ship, at(-1.8, 12.8, 16), 5, { bars: 2, width: 0.12 })
}
