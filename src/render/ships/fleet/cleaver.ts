import { addMast, addNozzle, addStrip, addWindows, at, createModel, type HullBox, type HullModel } from '../hulls/fittings.ts'
import { evenly } from '../kit/cladding.ts'
import { lying, scaled, symmetric } from '../kit/hull.ts'
import { beam, block, gunBarrel, hoop, turned } from '../kit/parts.ts'
import { plating, SWATCH } from '../kit/plating.ts'
import { splinters, type Strata, strata } from '../kit/strata.ts'
import { TONE } from '../kit/tones.ts'

// The frigate of Mara is what its name says: a slab of iron as high as a house, heated along
// its lower edge until it glows, and a handle full of engines to push it through whatever comes.

const SLAB = symmetric([[1.5, 9.4], [2.4, 8], [2.4, -2.4], [1.5, -9.6], [0.3, -13.4]])
const slab = lying([
  { at: -26, outline: symmetric([[0.7, 6.6], [1.2, 5.6], [1.2, -2.6], [0.8, -9], [0.2, -12.2]]) },
  { at: -23, outline: scaled(SLAB, 0.86, 0.98) },
  { at: 4, outline: SLAB },
  { at: 8.4, outline: symmetric([[1.6, 9.2], [2.6, 7.8], [2.6, 0], [1.8, -3.4], [0.5, -4.6]]) },
])
const GRIP = symmetric([[2.4, 6.4], [4.2, 4.4], [4.2, -0.6], [2.4, -3]])
const grip = lying([
  { at: 6.4, outline: scaled(GRIP, 0.7, 0.86, [0, 0.4]) },
  { at: 10, outline: scaled(GRIP, 0.8, 0.9, [0, 0.3]) },
  { at: 20, outline: GRIP },
  { at: 27, outline: scaled(GRIP, 1.12, 1.1) },
  { at: 29, outline: scaled(GRIP, 0.94) },
])

/** Bare iron near the edge, where paint would burn off anyway. */
const iron: Strata['swatch'] = ({ layer, dice }) => {
  const roll = dice()
  return roll < 0.2 ? 'dark' : roll < 0.42 ? 'second' : roll < 0.47 && layer > 0 ? 'accent' : 'main'
}

export function buildCleaver(): HullModel {
  const model = createModel()
  addSlab(model.ship)
  addGrip(model)
  addGuns(model.ship)
  return model
}

function addSlab(ship: HullBox): void {
  ship.add('works', slab.core(-25.8, 8.2, 0.1, 10), { color: TONE.gunmetal })
  for (const [side, rows, seed] of [[1, 5, 5], [2, 3, 7]] as const) strata(ship, slab, { side, along: [-25.8, 8.2], rows, layers: 2, length: [4, 15], lift: [0.14, 0.26], cover: 0.93, seed, swatch: iron, mirrored: true })
  strata(ship, slab, { side: 0, along: [-25.8, 8.2], rows: 1, layers: 2, length: [3, 9], lift: [0.14, 0.24], seed: 11, swatch: iron, mirrored: true })
  plating(ship, slab, { side: 9, along: [-25.6, 8], size: 5, busy: 0.4, seed: 13, swatch: () => 'second' })
  splinters(ship, slab, { side: 9, across: 0.5, along: [-22, 6], count: 10, size: [0.8, 7], seed: 17, fitting: { swatch: SWATCH.dark } })
  // The edge: the thinner the iron, the hotter it runs
  plating(ship, slab, { side: 3, along: [-25.4, 7], across: [0.02, 0.5], size: 6, busy: 0, seed: 19, swatch: () => 'dark', mirrored: true })
  addStrip(ship, slab, { side: 3, across: 0.62, along: [-25, 5.6], width: 0.3, lift: 0.02, fitting: { mirrored: true } })
  addStrip(ship, slab, { side: 3, across: 0.94, along: [-25, 5.6], width: 0.62, lift: 0.05, fitting: { mirrored: true } })
  // It can be hung on a hook like any other. The furnace is in there.
  ship.add('metal', hoop([[-2.9, 2.3], [-2.9, 3.3], [2.9, 3.3], [2.9, 2.3]], 24).rotateY(Math.PI / 2).translate(0, 3.6, -18), { color: TONE.titanium })
  ship.add('glow', hoop([[-2.7, 1.8], [-2.7, 2.4], [2.7, 2.4], [2.7, 1.8]], 24).rotateY(Math.PI / 2).translate(0, 3.6, -18), { color: '#8fd0ff' })
  ship.add('metal', turned([[-2.4, 0.1], [-2.4, 2.1], [2.4, 2.1], [2.4, 0.1]], 24).rotateY(Math.PI / 2).translate(0, 3.6, -18), { color: TONE.soot })
  for (const across of [0.16, 0.3]) addWindows(ship, slab, { side: 1, across, along: [-10, 6], step: 1.3, size: [0.5, 0.3], lift: 0.7, asleep: 0.5, fitting: { mirrored: true } })
}

function addGrip(model: HullModel): void {
  const { ship } = model
  ship.add('works', grip.core(6.6, 28.8, 0.14, 8), { color: TONE.gunmetal })
  for (const [side, rows, seed] of [[0, 2, 31], [1, 3, 33], [2, 2, 35]] as const) strata(ship, grip, { side, along: [6.6, 28.8], rows, layers: 2, length: [3, 10], lift: [0.14, 0.26], cover: 0.9, seed, swatch: iron, mirrored: true })
  plating(ship, grip, { side: 3, along: [8, 28.6], size: 5, seed: 37, swatch: mostlyDark })
  plating(ship, grip, { side: 7, along: [7, 28.6], size: 4, busy: 0.5, seed: 39, swatch: () => 'main' })
  // Rivets as large as cars
  ship.add('metal', evenly(12, 24, 2).map((z) => turned([[-4.9, 0.2], [-4.8, 1.1], [4.8, 1.1], [4.9, 0.2]], 14).rotateY(Math.PI / 2).translate(0, 1.6, z)), { color: TONE.titanium })
  for (const z of [16, 20.5, 25]) {
    ship.add('works', turned([[0, 0.9], [4.4, 0.7], [4.5, 0.95], [5.2, 0.9], [5.2, 0.6]], 12).rotateX(-Math.PI / 2 + 0.3).translate(z === 20.5 ? -1.2 : 1.2, 5.8, z), { color: TONE.steel })
  }
  ship.add('metal', turned([[28.6, 3.8], [29.2, 3.4], [29.2, 0.2]], 18).translate(0, 1.7, 0), { color: TONE.soot })
  addNozzle(model, at(0, 2, 29.8), 2.5, { sides: 16 })
  addNozzle(model, at(3.2, 4.6, 29.2), 0.8, { sides: 8, mirrored: true })
  addNozzle(model, at(3, -0.9, 29.2), 0.8, { sides: 8, mirrored: true })
  addMast(ship, at(0.8, 9.2, 2), 6, { bars: 3, width: 0.12 })
}

const mostlyDark = () => 'dark' as const

function addGuns(ship: HullBox): void {
  ship.add('metal', gunBarrel(13, 0.4, 7).map((part) => part.translate(3.7, 1.2, -27)), { color: TONE.steel, mirrored: true })
  ship.add('works', block(1.9, 2.2, 9, 0.2).translate(3.6, 1.2, -9.6), { color: TONE.gunmetal, mirrored: true })
  ship.add('paint', block(2.1, 1, 7, 0.16, 0.8).translate(3.8, 2.4, -10), { swatch: SWATCH.accent, mirrored: true })
  ship.add('metal', beam(at(2, 0.4, -5), at(3.8, 1, 2), 0.5, 0.8), { color: TONE.graphite, mirrored: true })
}
