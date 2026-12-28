import { addMast, addNozzle, addStrip, addWindows, at, coat, createModel, type HullBox, type HullModel, LAMP, mostly } from '../hulls/fittings.ts'
import { evenly } from '../kit/cladding.ts'
import { type Corner, lying, scaled, standing, symmetric } from '../kit/hull.ts'
import { beam, block, hoop, turned } from '../kit/parts.ts'
import { plating, SWATCH } from '../kit/plating.ts'
import { TONE } from '../kit/tones.ts'

// The frigate of Vela: one straight cut through the dark, with a few towers hanging from it
// like the ones of the flagship. Most of its length is a single gun.

const BLADE = symmetric([[2.6, 2.1], [4.9, 0.8], [3.9, -1.7], [1.3, -2.5]])
const blade = lying([
  { at: -31, outline: scaled(BLADE, 0.14, 0.26) },
  { at: -22, outline: scaled(BLADE, 0.56, 0.62) },
  { at: -2, outline: scaled(BLADE, 0.94) },
  { at: 18, outline: scaled(BLADE, 1.08) },
  { at: 25, outline: scaled(BLADE, 0.96) },
  { at: 27, outline: scaled(BLADE, 0.8) },
])

const PLAN: Corner[] = symmetric([[0.42, 1], [1, 0.42], [1, -0.42], [0.42, -1]])
/** Place along the ship, depth and half the width of every hanging tower. */
const TOWERS = [[-7, 6, 0.8], [-1.6, 10.5, 1.1], [4.6, 17, 1.5], [11, 12.5, 1.25], [16.6, 7.5, 1]] as const

export function buildLancet(): HullModel {
  const model = createModel()
  addBlade(model.ship)
  addLance(model.ship)
  TOWERS.forEach(([z, depth, width], i) => addTower(model.ship, z, depth, width, 101 + i * 19))
  addStern(model)
  return model
}

function addBlade(ship: HullBox): void {
  ship.add('works', blade.core(-30.6, 26.8, 0.1, 14), { color: TONE.gunmetal })
  coat(ship, blade, [-30.6, 26.8], [0], { size: 5, calm: 0.6, slant: 1.4, busy: 0.3, seed: 3, swatch: mostly('main', 'second', 0.18), mirrored: true })
  coat(ship, blade, [-30.6, 26.8], [1], { size: 6, calm: 0.7, slant: -0.6, busy: 0.1, seed: 7, swatch: mostly('main', 'accent', 0.3), mirrored: true })
  coat(ship, blade, [-28, 26.8], [2], { size: 5, slant: 0.6, busy: 0.3, seed: 11, swatch: mostly('second', 'main', 0.4, 0.04), mirrored: true })
  plating(ship, blade, { side: 7, along: [-30, 26.8], size: 5, calm: 0.6, busy: 0.4, seed: 17, swatch: mostly('main', 'second', 0.2) })
  plating(ship, blade, { side: 3, along: [-26, 26.8], size: 5, busy: 0.1, seed: 19, swatch: () => 'dark' })
  // The line of light all ships of Vela carry
  for (const [from, to] of [[-29, -12], [-10.6, 8], [9.4, 26]] as const) addStrip(ship, blade, { side: 1, across: 0.94, along: [from, to], width: 0.2, lift: 0.28, fitting: { mirrored: true } })
  for (const across of [0.34, 0.6]) addWindows(ship, blade, { side: 0, across, along: [-12, 24], step: 1.5, size: [0.56, 0.24], lift: 0.36, asleep: 0.5, fitting: { mirrored: true } })
  const bridge = lying([
    { at: 9, outline: symmetric([[0.9, 2.6], [1.3, 2.4], [1.7, 1.8]]) },
    { at: 11.4, outline: symmetric([[1.1, 4.4], [1.7, 4], [2.2, 1.8]]) },
    { at: 19, outline: symmetric([[1.2, 4.6], [1.8, 4.2], [2.4, 1.8]]) },
    { at: 21, outline: symmetric([[0.7, 3], [1.1, 2.8], [1.8, 1.8]]) },
  ])
  ship.add('works', bridge.core(9.2, 20.8, 0.06, 5), { color: TONE.gunmetal })
  coat(ship, bridge, [9, 21], [0, 1], { size: 3.4, busy: 0.3, seed: 23, swatch: mostly('main', 'accent', 0.3), mirrored: true })
  plating(ship, bridge, { side: 5, along: [9, 21], size: 4, seed: 29, swatch: () => 'main' })
  ship.add('glow', evenly(-0.8, 0.8, 5).map((x) => block(0.26, 0.3, 0.2, 0.03).rotateX(-0.7).translate(x, 3.7, 10.2)), { color: LAMP.cabin })
  addMast(ship, at(0.8, 4.4, 17), 6.4, { bars: 4, width: 0.1 })
  addMast(ship, at(-0.9, 4.4, 14.6), 3.2, { bars: 2, width: 0.08 })
}

/** The gun runs through the whole bow and out in front of it. */
function addLance(ship: HullBox): void {
  ship.add('metal', turned([[-39, 0.2], [-38.8, 0.44], [-37.4, 0.44], [-37.2, 0.3], [-30, 0.4], [-26, 0.8]], 14), { color: TONE.titanium })
  for (const z of evenly(-36, -30.6, 5)) ship.add('metal', hoop([[z, 0.36], [z, 0.72], [z + 0.3, 0.72], [z + 0.3, 0.36]], 14), { color: TONE.steel })
  for (const z of evenly(-35.5, -31, 4)) ship.add('glow', hoop([[z, 0.35], [z, 0.52], [z + 0.16, 0.52], [z + 0.16, 0.35]], 14), { color: LAMP.drive })
  ship.add('paint', [block(0.4, 0.5, 12, 0.06, 0.9).translate(0, 0.9, -32), block(0.4, 0.5, 9, 0.06, 0.9).translate(0, -0.9, -30.6)], { swatch: SWATCH.accent })
}

function addTower(ship: HullBox, z: number, depth: number, width: number, seed: number): void {
  const top = -1.6
  const steps = [[0, 0.44, 1], [0.44, 0.76, 0.7], [0.76, 1, 0.42]] as const
  steps.forEach(([from, to, size], i) => {
    const plan = scaled(PLAN, width * size, width * size * 1.5)
    const [high, low] = [top - depth * from + 0.2, top - depth * to]
    const storey = standing([{ at: low, outline: scaled(plan, i === 2 ? 0.12 : 0.88), shift: [0, -z] }, { at: high, outline: plan, shift: [0, -z] }])
    ship.add('works', storey.core(low, high, 0.05, 2), { color: TONE.gunmetal })
    for (let side = 0; side < 8; side++) {
      const isWide = side % 2 === 1
      if (isWide && i < 2) plating(ship, storey, { side, along: [low, high], size: 30, calm: 1, busy: 0, lift: [0.05, 0.08], layer: 'decks', seed: seed + side, swatch: () => 'main' })
      else plating(ship, storey, { side, along: [low, high], size: 4, busy: 0, lift: [0.06, 0.16], seed: seed + side, swatch: mostly('main', 'second', 0.4) })
    }
    if (i < 2) ship.add('glow', block(width * size * 2.02, 0.1, width * size * 1.4, 0.02).translate(0, low - 0.02, z), { color: LAMP.drive })
  })
  ship.add('glow', block(0.2, 0.3, 0.2, 0.03).translate(0, top - depth - 0.3, z), { color: LAMP.port })
}

function addStern(model: HullModel): void {
  const { ship } = model
  ship.add('metal', turned([[26.6, 2.5], [27.1, 2.2], [27.1, 0.2]], 18).scale(1.4, 0.72, 1), { color: TONE.soot })
  addNozzle(model, at(0, -0.2, 27.6), 1.35, { sides: 14 })
  addNozzle(model, at(2.6, 0, 27.4), 0.85, { sides: 10, mirrored: true })
  ship.add('metal', beam(at(3.4, 0.4, 16), at(6.8, 1.2, 25), 0.3, 1.2), { color: TONE.graphite, mirrored: true })
  ship.add('paint', block(0.5, 1, 8, 0.1, 0.6).rotateY(Math.PI).translate(6.9, 1.2, 25.6), { swatch: SWATCH.accent, mirrored: true })
}
