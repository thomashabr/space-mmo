import { type BufferGeometry, MathUtils, Matrix4, Vector3 } from 'three'
import { PIERS } from '../../sim/landmarks/station.ts'
import { DOCKS } from '../../sim/docks.ts'
import { addMast, addStrip, addWindows, at, type HullBox, LAMP, mostly, planted, tipped } from '../ships/hulls/fittings.ts'
import { evenly } from '../ships/kit/cladding.ts'
import { createDice } from '../ships/kit/dice.ts'
import { type Corner, type Hull, lying, scaled, standing, symmetric } from '../ships/kit/hull.ts'
import { beam, block, hoop, turned } from '../ships/kit/parts.ts'
import { plating, SWATCH } from '../ships/kit/plating.ts'
import { TONE } from '../ships/kit/tones.ts'
import { createBuilding, slabs, WALL } from './building.ts'

// A city around a needle, seven hundred meters tall. People live on the plate, big ships
// lie at its piers and traders stop below. Its solid parts are in src/sim/landmarks.

const SIDES = 14
/** Meters from the axis of the station to the wall that traders stop at. */
export const QUAY = 91
/** Tip of the mast and of the needle. */
export const TIPS = { top: 446, bottom: -330 } as const

const polygon = (sides: number, radius: number): Corner[] =>
  Array.from({ length: sides }, (_, i): Corner => {
    const angle = Math.PI / 2 - ((i + 0.5) / sides) * Math.PI * 2
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  })

const spindle = (rows: readonly (readonly [number, number])[]): Hull => standing(rows.map(([height, radius]) => ({ at: height, outline: polygon(SIDES, radius) })))

/** Height and radius, from the needle to the crown. People have windows where there are decks. */
const FLOORS: readonly { rows: [number, number][]; size: number; decks: boolean; signal: boolean }[] = [
  { rows: [[-330, 3], [-250, 14], [-150, 27], [-92, 34]], size: 26, decks: false, signal: true },
  { rows: [[-84, 44], [-60, 62], [-30, 70]], size: 26, decks: true, signal: false },
  { rows: [[-24, 150], [-14, 172], [6, 176], [16, 160]], size: 30, decks: false, signal: false },
  { rows: [[22, 84], [46, 78], [70, 60]], size: 24, decks: true, signal: false },
  { rows: [[76, 42], [150, 36], [190, 26]], size: 24, decks: true, signal: false },
  { rows: [[198, 22], [270, 13], [360, 2]], size: 24, decks: false, signal: true },
]

export function buildStation(): HullBox {
  const station = createBuilding()
  FLOORS.forEach(({ rows, size, decks, signal }, i) => {
    const hull = spindle(rows)
    const along: [number, number] = [rows[0][0], rows.at(-1)![0]]
    const walls = mostly('main', 'second', 0.24, 0.05)
    station.add('works', hull.core(...along, 1.4, 10), { color: TONE.gunmetal })
    for (let side = 0; side < SIDES; side++) {
      const seed = 1100 + i * 100 + side * 3
      const isInhabited = decks && side % 3 !== 0
      if (isInhabited) {
        plating(station, hull, { side, along, size: 60, calm: 1, busy: 0, lift: [0.4, 0.8], flat: WALL, layer: 'decks', seed, swatch: () => 'main' })
        for (const across of [0.12, 0.3, 0.5, 0.7, 0.88]) addWindows(station, hull, { side, across, along: [along[0] + 4, along[1] - 4], step: 5.5, size: [2.2, 2.2], lift: 1, asleep: 0.45 })
      } else {
        slabs(station, hull, along, [side], { size, slant: 3, lift: [0.6, 2], seed, swatch: signal ? tipped(-300, walls) : walls })
        if (side % 2 === 0) for (const across of [0.4, 0.6]) addWindows(station, hull, { side, across, along: [along[0] + 14, along[1] - 14], step: 9, size: [3, 1.4], lift: 2.2, asleep: 0.6 })
      }
    }
  })
  addNecks(station)
  addStreets(station)
  addPiers(station)
  addDocks(station)
  for (const [x, z, y, height] of [[0, 0, 356, TIPS.top - 356], [70, 20, 14, 60], [-96, -30, 14, 74], [40, -110, 14, 52]] as const) addMast(station, at(x, y, z), height, { bars: 4, width: 1.1 })
  return station
}

const UPRIGHT = new Matrix4().makeRotationX(-Math.PI / 2)
const lyingRing = (y: number, radius: number, height: number): BufferGeometry =>
  hoop([[-height / 2, radius - 3], [-height / 2, radius], [height / 2, radius], [height / 2, radius - 3]], SIDES * 3).applyMatrix4(UPRIGHT).translate(0, y, 0)

/** The joints between the floors glow from within. */
function addNecks(station: HullBox): void {
  for (const [y, radius] of [[-88, 34], [-27, 66], [19, 78], [73, 40], [194, 21]] as const) {
    station.add('metal', lyingRing(y, radius, 5), { color: TONE.graphite })
    station.add('glow', lyingRing(y, radius + 0.8, 1.2), { color: '#ffb066' })
  }
}

/** Streets, blocks of houses and lit roofs on the plate of the city. */
function addStreets(station: HullBox): void {
  const dice = createDice(1777)
  station.add('works', turned([[-24, 148], [-24, 40]], SIDES * 3).applyMatrix4(UPRIGHT), { color: TONE.steel })
  station.add('works', turned([[15.4, 156], [15.8, 60]], SIDES * 3).applyMatrix4(UPRIGHT), { color: TONE.steel })
  const houses = 240
  for (let i = 0; i < houses; i++) {
    const angle = (i / houses) * Math.PI * 2 * 7
    const reach = 88 + (i % 7) * 10 + dice() * 5
    const [width, depth, height] = [5 + dice() * 8, 5 + dice() * 8, (4 + dice() ** 2 * 26) * (1.2 - (reach - 88) / 130)]
    const spot = new Matrix4().makeRotationY(-angle).setPosition(Math.cos(angle) * reach, 15 + height / 2, Math.sin(angle) * reach)
    station.add(dice() < 0.55 ? 'decks' : 'paint', block(depth, height, width, 0.5).applyMatrix4(spot), { swatch: dice() < 0.7 ? SWATCH.main : SWATCH.second })
    if (dice() < 0.5) station.add('glow', block(depth * 0.5, 0.5, 0.5, 0.1).applyMatrix4(spot.clone().multiply(new Matrix4().makeTranslation(0, height / 2 + 0.3, 0))), { color: dice() < 0.7 ? LAMP.cabin : LAMP.drive })
  }
}

/** Looks away from the axis of the station, for arms that are built along +Z. */
const outwards = (angle: number, height: number): Matrix4 => planted(at(0, 1, 0), at(0, height, 0), new Vector3(-Math.cos(angle), 0, -Math.sin(angle)))

/** Arms where the big ships lie. */
function addPiers(station: HullBox): void {
  const outline = symmetric([[5, 7], [9, 3], [9, -4], [5, -8]])
  const { from, to, height } = PIERS
  const pier = lying([{ at: from, outline: scaled(outline, 1.5) }, { at: to, outline: scaled(outline, 0.8) }])
  PIERS.angles.forEach((angle, i) => {
    const arm = createBuilding()
    const seed = 1300 + i * 60
    arm.add('works', pier.core(from, to, 0.6, 6), { color: TONE.gunmetal })
    slabs(arm, pier, [from, to], [0, 1, 2], { size: 22, slant: 2, lift: [0.4, 1.2], seed, swatch: mostly('main', 'second', 0.4, 0.1), mirrored: true })
    slabs(arm, pier, [from, to], [3, 7], { size: 22, slant: 2, lift: [0.4, 1.2], seed: seed + 30, swatch: mostly('main', 'accent', 0.12, 0.1) })
    const berths = evenly(from + 40, to - 10, 3)
    arm.add('glow', evenly(from + 20, to - 4, 12).map((z) => block(1.4, 0.6, 3, 0.1).translate(0, 7.4, z)), { color: LAMP.cabin })
    arm.add('metal', berths.map((z) => block(44, 3, 5, 0.6).translate(0, -2, z)), { color: TONE.steel })
    arm.add('glow', [-1, 1].flatMap((side) => berths.map((z) => block(1.6, 1.6, 1.6, 0.2).translate(side * 22, -2, z))), { color: LAMP.port })
    station.join(arm.transform(outwards(angle, height)))
  })
}

/** A short arm for every lane, with a quay at its end that traders stop at. */
function addDocks(station: HullBox): void {
  const beamOutline = symmetric([[2.6, 3], [4, 1], [4, -1.4], [2.6, -3.2]])
  const headOutline = symmetric([[8, 6], [13, 3], [13, -3], [8, -6]])
  DOCKS.forEach(({ angle, height }, i) => {
    const arm = createBuilding()
    const root = MathUtils.mapLinear(height, -84, -200, 36, 16)
    const neck = QUAY - 14
    const corridor = lying([{ at: root, outline: scaled(beamOutline, 1.3) }, { at: neck, outline: beamOutline }])
    const head = lying([{ at: neck, outline: scaled(headOutline, 0.7) }, { at: QUAY - 7, outline: headOutline }, { at: QUAY, outline: scaled(headOutline, 0.9) }])
    const seed = 1700 + i * 60
    for (const { hull, along, size } of [{ hull: corridor, along: [root, neck], size: 14 }, { hull: head, along: [neck, QUAY], size: 8 }] as const) {
      arm.add('works', hull.core(along[0], along[1], 0.4, 5), { color: TONE.gunmetal })
      slabs(arm, hull, along, [0, 1, 2], { size, slant: 1, lift: [0.2, 0.6], seed, swatch: hull === head ? mostly('accent', 'main', 0.4, 0.04) : mostly('main', 'second', 0.3, 0.1), mirrored: true })
      slabs(arm, hull, along, [3, 7], { size, slant: 1, lift: [0.2, 0.6], seed: seed + 30, swatch: mostly('second', 'dark', 0.4, 0.1) })
    }
    addWindows(arm, corridor, { side: 1, across: 0.5, along: [root + 4, neck - 3], step: 3.4, size: [1.4, 0.7], lift: 0.7, asleep: 0.2, fitting: { mirrored: true } })
    addStrip(arm, head, { side: 0, across: 0.4, along: [neck + 1, QUAY - 1], width: 0.4, lift: 0.8, fitting: { mirrored: true } })
    // Struts, and clamps that reach for the ship
    for (const side of [-1, 1]) {
      arm.add('metal', beam(at(side * 5, -12, root - 4), at(side * 6, -5, neck), 1.6, 2), { color: TONE.steel })
      for (const y of [-4.4, 4.4]) arm.add('metal', beam(at(side * 9, y, QUAY - 2), at(side * 9, y * 1.2, QUAY + 5), 1.4, 1.2), { color: TONE.titanium })
    }
    arm.add('metal', turned([[0, 2.6], [0, 4.2], [2.4, 4.2], [2.6, 3.4], [4.4, 3.4], [4.4, 2.6]], 20).translate(0, 0, QUAY - 0.4), { color: TONE.titanium })
    arm.add('glow', [-5, 5].map((y) => block(20, 0.5, 0.6, 0.1).translate(0, y, QUAY + 0.2)), { color: LAMP.drive })
    station.join(arm.transform(outwards(angle, height)))
  })
}
