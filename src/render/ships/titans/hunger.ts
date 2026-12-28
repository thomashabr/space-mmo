import { MathUtils, Matrix4 } from 'three'
import { evenly } from '../kit/cladding.ts'
import { createDice } from '../kit/dice.ts'
import { type Hull, lying, symmetric } from '../kit/hull.ts'
import { beam, block, hoop, pipe, turned } from '../kit/parts.ts'
import { fixtureAt } from '../kit/plating.ts'
import { splinters, type Strata, strata } from '../kit/strata.ts'
import { TONE } from '../kit/tones.ts'
import { addMast, addNozzle, addWindows, at, createModel, type HullBox, type HullModel } from '../hulls/fittings.ts'

// The flagship of Mara: a foundry that eats what it destroys. Two jaws around an open
// furnace in front, a mountain of engines behind, and a row of chimneys along its back.
// Built at a fifth of its size, so that plates and windows grow with it.

const FIRE = '#ff6a24'
const EMBER = '#ff3d12'

const body = lying([
  { at: -100, outline: symmetric([[2.4, 7], [5, 5.4], [6, 2.4], [5.6, 0.6], [3.4, 0], [1.6, 0]]) },
  { at: -74, outline: symmetric([[5, 14.6], [11, 11.4], [14, 5.4], [13.4, 0.4], [9, -1.6], [4, -1.6]]) },
  { at: -34, outline: symmetric([[6.4, 19], [14, 15], [17.6, 7], [17, -0.6], [11.4, -3], [5, -3]]) },
  { at: 4, outline: symmetric([[5, 15], [10, 11.6], [13, 4.4], [13, -4.6], [9, -9.4], [4, -10.4]]) },
  { at: 48, outline: symmetric([[8, 25], [16.4, 19], [21.6, 7.6], [21.6, -8.6], [15, -19.4], [6.6, -22.4]]) },
  { at: 92, outline: symmetric([[11, 39], [22, 30], [29.4, 12], [29.4, -13], [20.4, -29.4], [9, -34]]) },
  { at: 120, outline: symmetric([[10.4, 35.6], [21, 27.4], [28, 11], [28, -12], [19.4, -27], [8.6, -31]]) },
  { at: 131, outline: symmetric([[8, 27], [16.6, 21], [22.4, 8.4], [22.4, -9.4], [15.4, -21], [6.8, -24]]) },
])

const jaw = lying([
  { at: -142, outline: symmetric([[1.6, -15.6], [4.2, -16], [5.2, -17.6], [3.6, -20], [1.4, -20.6]]) },
  { at: -116, outline: symmetric([[8, -13.6], [13, -14.4], [15.4, -18.6], [11, -25.6], [4.4, -28.4]]) },
  { at: -66, outline: symmetric([[10, -14], [16.4, -15], [19, -21], [13.6, -31], [5.6, -35.4]]) },
  { at: -14, outline: symmetric([[8, -9], [13.4, -10.6], [15.6, -17], [11, -27], [4.4, -31]]) },
  { at: 34, outline: symmetric([[6, -10], [11, -12], [13, -16.4], [9, -24.6], [3.6, -27]]) },
])

export function buildHunger(): HullModel {
  const model = createModel()
  const { ship } = model
  addArmor(ship)
  addMouth(ship)
  addChimneys(ship)
  addStern(model)
  return model
}

/** Bare iron, rust only where it was mended, and yellow on whatever is meant to be feared. */
const iron: Strata['swatch'] = ({ u, across, layer, dice }) => {
  if (u < -96 && layer > 0 && dice() < 0.6) return 'accent'
  const mended = Math.sin(u * 0.11 + across * 5) + Math.sin(u * 0.043 + 2) > 0.95
  if (mended && dice() < 0.7) return 'second'
  return dice() < 0.22 ? 'dark' : 'main'
}

/** Whole blocks of armor that stand off the hull and give it a broken outline. */
function addBlocks(ship: HullBox, hull: Hull, sides: readonly number[], along: readonly [number, number], count: number, seed: number): void {
  const dice = createDice(seed)
  for (let i = 0; i < count; i++) {
    const side = sides[Math.floor(dice() * sides.length)]
    const spot = hull.spot(MathUtils.lerp(...along, dice()), side, 0.1 + dice() * 0.8)
    const [wide, high, long] = [4 + dice() * 7, 2.4 + dice() * 4.4, 8 + dice() * 20]
    const place = fixtureAt(hull.skin, spot, 1.4)
    ship.add('paint', block(wide, high, long, 0.5, 0.86).applyMatrix4(place), { swatch: dice() < 0.24 ? 3 : 0, mirrored: true })
    ship.add('works', block(wide * 0.7, high * 0.5, long * 0.8, 0.3).applyMatrix4(place.clone().multiply(new Matrix4().makeTranslation(0, high * 0.5, 0))), { color: TONE.gunmetal, mirrored: true })
    ship.add('paint', evenly(-0.36, 0.36, 3).map((share) => block(wide * 0.94, 0.7, long * 0.2, 0.2, 0.9).applyMatrix4(place.clone().multiply(new Matrix4().makeTranslation(0, high * 0.76, long * share)))), { swatch: 0, mirrored: true })
  }
}

function addArmor(ship: HullBox): void {
  ship.add('works', body.core(-99.6, 130.6, 1, 26), { color: TONE.gunmetal })
  ship.add('works', jaw.core(-141.6, 33.6, 0.9, 20), { color: TONE.gunmetal })
  const rows = [3, 4, 5, 4, 3]
  rows.forEach((count, side) => {
    strata(ship, body, { side, along: [-99, 130], rows: count, layers: 4, length: [6, 44], lift: [0.4, 0.85], cover: 0.9, seed: 11 + side * 7, swatch: iron, mirrored: true })
    splinters(ship, body, { side, across: 0.98, along: [-92, 128], count: 80, size: [1.9, 34], seed: 71 + side * 5, fitting: { swatch: side % 2, mirrored: true } })
  })
  strata(ship, body, { side: 11, along: [-99, 130], rows: 3, layers: 3, length: [6, 30], lift: [0.4, 0.8], cover: 0.9, seed: 57, swatch: iron })
  strata(ship, body, { side: 5, along: [-99, 130], rows: 2, layers: 2, length: [6, 30], lift: [0.3, 0.6], cover: 0.86, seed: 59, swatch: () => 'dark' })
  ;[2, 3, 4].forEach((count, i) => {
    const side = i + 1
    strata(ship, jaw, { side, along: [-141, 33], rows: count, layers: 4, length: [6, 40], lift: [0.4, 0.8], cover: 0.9, seed: 111 + side * 7, swatch: (place) => iron({ ...place, u: place.u + 24 }), mirrored: true })
    splinters(ship, jaw, { side, across: 0.98, along: [-134, 30], count: 60, size: [1.7, 28], seed: 131 + side * 5, fitting: { swatch: side % 2, mirrored: true } })
  })
  strata(ship, jaw, { side: 4, along: [-141, 33], rows: 2, layers: 3, length: [6, 30], lift: [0.4, 0.7], seed: 151, swatch: iron })
  addBlocks(ship, body, [1, 2, 2, 3], [-80, 122], 34, 191)
  addBlocks(ship, body, [0, 4], [-60, 122], 16, 193)
  addBlocks(ship, jaw, [2, 3], [-120, 24], 16, 197)
  addCracks(ship, body, 1, [-60, 118], 9, 171)
  addCracks(ship, body, 2, [-70, 122], 14, 173)
  addCracks(ship, body, 3, [10, 122], 9, 177)
  addCracks(ship, jaw, 2, [-120, 20], 8, 179)
  for (const across of [0.24, 0.42, 0.6, 0.78]) addWindows(ship, body, { side: 2, across, along: [30, 124], step: 3.2, size: [1, 0.6], lift: 3.1, asleep: 0.72, color: '#ffb46a', fitting: { mirrored: true } })
}

/** The fire inside shows where two layers of armor have parted. */
function addCracks(ship: HullBox, hull: Hull, side: number, along: readonly [number, number], count: number, seed: number): void {
  const dice = createDice(seed)
  const skin = hull.skin.raised(() => 0.7)
  for (let i = 0; i < count; i++) {
    const across = 0.08 + dice() * 0.84
    let u = MathUtils.lerp(...along, dice())
    let from = skin.at(...hull.spot(u, side, across))
    for (let k = 0; k < 4; k++) {
      u = MathUtils.clamp(u + 3 + dice() * 9, ...along)
      const to = skin.at(...hull.spot(u, side, MathUtils.clamp(across + (dice() - 0.5) * 0.05, 0, 1)))
      if (from.distanceTo(to) > 0.5) ship.add('glow', beam(from, to, 0.5 + dice() * 0.9, 0.5), { color: dice() < 0.5 ? FIRE : EMBER, mirrored: true })
      from = to
    }
  }
}

function addMouth(ship: HullBox): void {
  // Molten metal on the floor of the lower jaw, and what it lights above
  for (const z of evenly(-122, -14, 24)) {
    const reach = 6.6 + 3 * Math.sin(((z + 130) / 120) * Math.PI)
    ship.add('glow', block(reach * 1.7, 0.6, 3.3, 0.1).translate(0, -13.4 - Math.sin(z * 0.7) * 0.4, z), { color: Math.sin(z * 1.7) > 0 ? FIRE : EMBER })
    ship.add('metal', block(reach * 2.2, 1.2, 1, 0.2).translate(0, -13, z + 2.3), { color: TONE.soot })
  }
  ship.add('glow', turned([[-20, 0.4], [-18, 7.4], [-14, 9]], 20).scale(1.1, 0.7, 1).translate(0, -7.6, 0), { color: FIRE })
  for (const i of [0, 1, 2, 3, 4, 5, 6]) ship.add('metal', beam(at(-9 + i * 3, -1, -21), at(-9 + i * 3, -14, -20), 0.9, 1.2), { color: TONE.soot })
  // Teeth
  const dice = createDice(211)
  for (const z of evenly(-134, -26, 22)) {
    const long = 2.4 + dice() * 4.4
    const x = 4 + 9 * MathUtils.smoothstep(z, -142, -112)
    ship.add('paint', block(1.7, long, 2.6, 0.24, 0.5).applyMatrix4(new Matrix4().makeRotationZ(0.12)).translate(x, -13.6 + long / 2, z), { swatch: 2, mirrored: true })
  }
  for (const z of evenly(-94, -28, 14)) {
    const long = 2 + dice() * 3.6
    const x = 5 + 9 * MathUtils.smoothstep(z, -100, -74)
    ship.add('paint', block(1.6, long, 2.4, 0.24, 0.5).rotateZ(Math.PI).translate(x, -0.6 - long / 2, z), { swatch: 2, mirrored: true })
  }
  // Pistons that close the jaw
  for (const [z, reach] of [[-8, 12], [6, 11]] as const) ship.add('metal', pipe([at(reach, 3, z + 10), at(reach + 2.6, -9, z - 6), at(reach + 1, -18, z - 14)], 1.3, 10), { color: TONE.titanium, mirrored: true })
}

function addChimneys(ship: HullBox): void {
  const dice = createDice(251)
  for (const [i, z] of evenly(12, 112, 11).entries()) {
    const foot = MathUtils.lerp(16, 36, MathUtils.smoothstep(z, 4, 92))
    const height = 9 + i * 1.2 + dice() * 9
    const width = 1.6 + dice() * 1.4
    for (const side of i % 3 === 1 ? [-1, 1] : [0]) {
      const lean = new Matrix4().makeRotationX(0.3).setPosition(side * (3.4 + dice() * 2), foot - 1.5, z)
      ship.add('works', turned([[0, width * 1.4], [height * 0.3, width], [height * 0.86, width * 0.9], [height * 0.88, width * 1.2], [height, width * 1.16], [height, width * 0.8], [height * 0.9, width * 0.7]], 14).rotateX(-Math.PI / 2).applyMatrix4(lean), { color: TONE.steel })
      ship.add('glow', turned([[height * 0.93, 0.05], [height * 0.93, width * 0.76]], 14).rotateX(-Math.PI / 2).applyMatrix4(lean), { color: FIRE })
      ship.add('metal', evenly(0.4, 0.78, 3).map((share) => hoop([[height * share, width * 0.9], [height * share, width * 1.14], [height * share + 0.5, width * 1.14], [height * share + 0.5, width * 0.9]], 14).rotateX(-Math.PI / 2).applyMatrix4(lean)), { color: TONE.graphite })
    }
  }
  addMast(ship, at(4, 37, 98), 22, { bars: 5, width: 0.4 })
  addMast(ship, at(-6, 35, 88), 13, { bars: 3, width: 0.3 })
}

function addStern(model: HullModel): void {
  addNozzle(model, at(0, 2, 133), 11, { sides: 24 })
  addNozzle(model, at(13.6, -9, 132), 6, { sides: 18, mirrored: true })
  addNozzle(model, at(11.6, 15, 132), 5, { sides: 16, mirrored: true })
  addNozzle(model, at(0, -16.6, 132), 4.4, { sides: 14 })
}
