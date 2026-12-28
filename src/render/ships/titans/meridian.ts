import { MathUtils, Vector3 } from 'three'
import { evenly } from '../kit/cladding.ts'
import { createDice } from '../kit/dice.ts'
import { type Corner, type Hull, lying, scaled, standing, type Station, symmetric } from '../kit/hull.ts'
import { beam, block, hoop } from '../kit/parts.ts'
import { plating } from '../kit/plating.ts'
import { splinters, strata } from '../kit/strata.ts'
import { TONE } from '../kit/tones.ts'
import { addMast, addNozzle, addStrip, addWindows, at, createModel, type HullBox, type HullModel, LAMP, mostly } from '../hulls/fittings.ts'

// The flagship of Vela: a city that hangs upside down from a single straight line. From
// afar one sees a comb of towers, from close up a million windows.
// Built at a fifth of its size, so that plates and windows grow with it.

const blade = lying([
  { at: -146, outline: symmetric([[0.4, 0.9], [0.9, 0.6], [1, 0.1], [0.7, -0.5], [0.2, -0.8]]) },
  { at: -122, outline: symmetric([[2.2, 2.6], [4.4, 1.9], [5, 0.4], [3.6, -1.9], [1.2, -2.8]]) },
  { at: -64, outline: symmetric([[6, 5], [11.4, 3.8], [12.8, 0.8], [9.6, -4.2], [3.2, -6]]) },
  { at: 16, outline: symmetric([[9, 6.4], [17, 5], [19, 1], [14.6, -7], [5, -9.6]]) },
  { at: 92, outline: symmetric([[11, 7.4], [21, 5.8], [23.6, 1], [18, -9], [6, -12.6]]) },
  { at: 126, outline: symmetric([[9.6, 6.6], [18.6, 5], [21, 0.8], [16.4, -8], [6, -11]]) },
  { at: 138, outline: symmetric([[7.6, 5], [15, 3.8], [17, 0.6], [13, -6], [5, -8]]) },
])

/** Low bridges on the line, all of them close to the stern. */
const citadel = lying([
  { at: 44, outline: symmetric([[1.4, 7], [2.2, 6.8], [2.8, 6]]) },
  { at: 58, outline: symmetric([[2, 13], [3.2, 12.4], [4.4, 6]]) },
  { at: 88, outline: symmetric([[2.2, 17], [3.6, 16.2], [5, 6]]) },
  { at: 98, outline: symmetric([[1.2, 11], [2, 10.4], [3.4, 6]]) },
])

/** The hanging city is deepest a little behind the middle. */
const depthAt = (z: number): number => 9 + 84 * Math.exp(-(((z - 30) / 44) ** 2)) + 16 * Math.exp(-(((z - 98) / 22) ** 2))

const PLAN: Corner[] = symmetric([[0.42, 1], [1, 0.42], [1, -0.42], [0.42, -1]])

export function buildMeridian(): HullModel {
  const model = createModel()
  const { ship } = model
  addBlade(ship)
  addCitadel(ship)
  addCity(ship)
  addStern(model)
  return model
}

function addBlade(ship: HullBox): void {
  const calm = mostly('main', 'second', 0.16)
  ship.add('works', blade.core(-145.6, 137.8, 0.7, 30), { color: TONE.gunmetal })
  for (const [side, rows, seed] of [[0, 4, 3], [1, 2, 5], [2, 4, 7], [3, 4, 11]] as const) {
    strata(ship, blade, { side, along: [-145, 137], rows, layers: 3, length: [7, 46], lift: [0.3, 0.55], seed, swatch: (place) => calm({ ...place, area: 1 }) ?? 'main', mirrored: true })
  }
  strata(ship, blade, { side: 4, along: [-145, 137], rows: 3, layers: 2, length: [6, 30], lift: [0.2, 0.5], seed: 13, swatch: () => 'second' })
  strata(ship, blade, { side: 9, along: [-145, 137], rows: 4, layers: 2, length: [10, 60], lift: [0.3, 0.4], seed: 17, swatch: (place) => calm({ ...place, area: 1 }) ?? 'main' })
  for (const [side, across, seed] of [[1, 0.95, 21], [2, 0.98, 23], [3, 0.9, 27]] as const) splinters(ship, blade, { side, across, along: [-120, 134], count: 90, size: [1.1, 26], seed, fitting: { swatch: 1, mirrored: true } })
  // One line of light under the edge, from the bow to the stern
  for (const [from, to] of [[-138, -70], [-64, 10], [16, 84], [90, 130]] as const) addStrip(ship, blade, { side: 2, across: 0.06, along: [from, to], width: 0.36, lift: 1.5, fitting: { mirrored: true } })
  for (const across of [0.3, 0.5, 0.7]) addWindows(ship, blade, { side: 2, across, along: [-110, 128], step: 2.1, size: [1, 0.5], lift: 1.7, asleep: 0.55, fitting: { mirrored: true } })
  for (const across of [0.25, 0.6]) addWindows(ship, blade, { side: 1, across, along: [-90, 124], step: 3.4, size: [1.2, 0.5], lift: 1.6, asleep: 0.6, fitting: { mirrored: true } })
}

function addCitadel(ship: HullBox): void {
  ship.add('works', citadel.core(44.5, 97.5, 0.3, 8), { color: TONE.gunmetal })
  plating(ship, citadel, { side: 1, along: [46, 97], size: 60, calm: 1, busy: 0, lift: [0.1, 0.16], layer: 'decks', seed: 31, swatch: () => 'main', mirrored: true })
  strata(ship, citadel, { side: 0, along: [44, 98], rows: 2, layers: 2, length: [4, 18], lift: [0.2, 0.3], seed: 33, swatch: () => 'main', mirrored: true })
  strata(ship, citadel, { side: 5, along: [44, 98], rows: 2, layers: 2, length: [4, 18], lift: [0.2, 0.3], seed: 35, swatch: () => 'main' })
  addMast(ship, at(0, 16.6, 84), 26, { bars: 5, width: 0.34 })
  addMast(ship, at(1.6, 12.6, 62), 13, { bars: 3, width: 0.22 })
  addMast(ship, at(-1.8, 15, 74), 9, { bars: 2, width: 0.2 })
}

/** A skyscraper that grows downwards in steps. */
function addTower(ship: HullBox, x: number, z: number, top: number, length: number, seed: number): void {
  const dice = createDice(seed)
  const width = 1.9 + length * 0.047 + dice() * 0.8
  const steps: [number, number, number][] = [[0, 0.34, 1], [0.34, 0.62, 0.78], [0.62, 0.84, 0.56], [0.84, 1, 0.3]]
  for (const [i, [from, to, size]] of steps.entries()) {
    const plan = scaled(PLAN, width * size, width * size * (0.9 + dice() * 0.5))
    const [high, low] = [top - length * from + (i ? 0.5 : 2), top - length * to]
    const stations: Station[] = [{ at: low, outline: scaled(plan, i === 3 ? 0.16 : 0.9), shift: [x, -z] }, { at: high, outline: plan, shift: [x, -z] }]
    const storey: Hull = standing(stations)
    ship.add('works', storey.core(low, high, 0.12, 2), { color: TONE.gunmetal })
    for (let side = 0; side < 8; side++) {
      const wide = side % 2 === 1 || side === 7
      if (i === 3) plating(ship, storey, { side, along: [low, high], size: 5, busy: 0.1, lift: [0.1, 0.3], seed: seed + side, swatch: () => 'main' })
      else if (wide || dice() < 0.4) plating(ship, storey, { side, along: [low, high], size: 90, calm: 1, busy: 0, lift: [0.14, 0.2], layer: 'decks', seed: seed + side, swatch: () => (i === 1 ? 'second' : 'main') })
      else strata(ship, storey, { side, along: [low, high], rows: 1, layers: 2, length: [3, 14], lift: [0.25, 0.35], seed: seed + side, swatch: () => 'main' })
    }
    // A ledge with a line of light where the tower steps back
    const reach = width * size * 0.93
    ship.add('metal', block(reach * 2, 0.7, reach * 2.1, 0.12, 0.96).translate(x, low + 0.2, z), { color: TONE.steel })
    if (dice() < 0.7) ship.add('glow', block(reach * 1.9, 0.2, reach * 2.14, 0.02).translate(x, low + 0.75, z), { color: i % 2 ? LAMP.drive : LAMP.cabin })
  }
  ship.add('metal', beam(at(x, top - length + 0.4, z), at(x, top - length * 1.12 - 1.5, z), 0.24, 0.24), { color: TONE.steel })
  ship.add('glow', block(0.5, 0.5, 0.5, 0.05).translate(x, top - length * 1.12 - 1.6, z), { color: LAMP.port })
}

function addCity(ship: HullBox): void {
  const dice = createDice(97)
  const row = evenly(-92, 118, 27)
  const ends: Vector3[] = []
  for (const [i, z] of row.entries()) {
    const deep = depthAt(z)
    const middle = z + (dice() - 0.5) * 3
    addTower(ship, 0, middle, -6, deep * (0.86 + dice() * 0.28), 700 + i * 31)
    ends.push(at(0, -6 - deep * 0.4, middle))
    const side = MathUtils.lerp(3, 12, MathUtils.smoothstep(z, -90, 40))
    if (z > -76) for (const way of [-1, 1]) addTower(ship, way * side * (0.8 + dice() * 0.3), z + 3 + dice() * 2, -4.6, deep * (0.36 + dice() * 0.36), 1700 + i * 31 + way * 7)
  }
  // Bridges between the towers, some of them lit
  for (let i = 0; i < ends.length - 1; i++) {
    for (const share of [0.55, 1, 1.4]) {
      if (dice() < 0.35) continue
      const [from, to] = [ends[i], ends[i + 1]].map((end) => end.clone().setY(-6 + (Math.max(ends[i].y, ends[i + 1].y) + 6) * share))
      ship.add('metal', beam(from, to, 0.9, 0.6), { color: TONE.graphite })
      ship.add('glow', beam(from.clone().setY(from.y + 0.36), to.clone().setY(to.y + 0.36), 0.2, 0.12), { color: LAMP.cabin })
    }
  }
}

function addStern(model: HullModel): void {
  const { ship } = model
  for (const [x, y, radius] of [[0, -1.2, 5.2], [10.6, -0.6, 3.9]] as const) addNozzle(model, at(x, y, 139), radius, { sides: 18, mirrored: x > 0 })
  for (const [x, y, radius] of [[5.4, 3, 1.1], [5.6, -4.6, 1.3], [14.8, 2, 0.9]] as const) addNozzle(model, at(x, y, 138.4), radius, { sides: 10, mirrored: true, cowl: false })
  for (const z of evenly(100, 130, 5)) ship.add('metal', hoop([[z, 1], [z, 1.2], [z + 0.6, 1.2], [z + 0.6, 1]], 16).scale(23, 9, 1).translate(0, -1, 0), { color: TONE.graphite })
}
