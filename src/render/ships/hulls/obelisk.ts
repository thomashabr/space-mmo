import { type BufferGeometry, Vector3 } from 'three'
import { SHIPS } from '../../../sim/config.ts'
import { Assembly } from '../kit/assembly.ts'
import { evenly } from '../kit/cladding.ts'
import { type Corner, type Hull, scaled, standing, type Station, symmetric } from '../kit/hull.ts'
import { beam, block, hoop, pipe, turned } from '../kit/parts.ts'
import { fixtureAt, plating, SWATCH } from '../kit/plating.ts'
import { TONE } from '../kit/tones.ts'
import { addMast, addSeat, addStrip, addWindows, at, coat, createModel, type HullBox, type HullLayer, type HullModel, LAMP, mostly, planted, turretFoot, turretPlaces } from './fittings.ts'

// A cathedral that flies standing up: a long keel like a blade, a nave full of lit windows,
// guns on its buttresses and a crown split in two.

const GOLD = '#c9973f'
/** Seen from above: right, and forward. */
const PLAN = symmetric([[0.42, 4.4], [2.1, 1.4], [2.1, -2], [1.45, -3.6]])
const cut = (height: number, wide: number, deep = wide, forward = 0): Station => ({ at: height, outline: scaled(PLAN, wide, deep), shift: [0, forward] })

const blade = standing([cut(-20.8, 0.07, 0.1, 2.9), cut(-11.5, 0.44, 0.5, 1.1), cut(-3.4, 0.84, 0.82)])
const nave = standing([cut(-2.4, 1.02, 0.94, -0.2), cut(3.2, 1.3, 1.12), cut(7.6, 1.14, 1)])
const spine = standing([cut(-12.4, 0.26, 0.4, 0.7), cut(2, 0.72, 0.8), cut(8.2, 0.5, 0.6)])

/** One horn of the crown. The right one is taller, because the bridge sits in it. */
const HORN: Corner[] = [[0.65, 3.9], [1.3, 3.75], [2.5, 1], [2.5, -1.9], [1.8, -3.2], [0.65, -3.2]]
const hornOf = (top: number): Hull =>
  standing([
    { at: 8.4, outline: HORN },
    { at: 12.4, outline: scaled(HORN, 1.06, 0.92, [0, 0.25]) },
    { at: top - 3.4, outline: scaled(HORN, 0.7, 0.48, [0.86, 1.3]) },
    { at: top, outline: scaled(HORN, 0.22, 0.1, [1.7, 2.7]) },
  ])

const PYLON: Corner[] = [[4.6, 1.6], [5.3, 0.95], [5.3, -1.5], [4.7, -2.2], [4.15, -1.5], [4.15, 0.95]]
const pylon = standing([
  { at: -9.4, outline: scaled(PYLON, 1, 0.12), shift: [0, 1.5] },
  { at: -3, outline: PYLON },
  { at: 5.6, outline: PYLON },
  { at: 11.4, outline: scaled(PYLON, 1, 0.2), shift: [0, -0.9] },
])

const bronze = mostly('main', 'second', 0.24, 0.02)
const dusky = mostly('second', 'dark', 0.36, 0.06)

function addBody(ship: HullBox, hull: Hull, along: [number, number], size: number, seed: number): void {
  const [from, to] = along
  ship.add('works', hull.core(from, to, 0.16, 16), { color: TONE.gunmetal })
  // Cheeks towards the front, then flanks with rows of decks, then the back
  coat(ship, hull, along, [0], { size, slant: 1, seed, lift: [0.12, 0.3], swatch: bronze, mirrored: true })
  plating(ship, hull, { side: 1, along, across: [0, 0.3], size, slant: 0.6, seed: seed + 1, swatch: bronze, mirrored: true })
  plating(ship, hull, { side: 1, along, across: [0.74, 1], size, slant: -0.6, seed: seed + 2, swatch: bronze, mirrored: true })
  plating(ship, hull, { side: 1, along: [from + 0.4, to - 0.4], across: [0.32, 0.72], size: 8, calm: 1, busy: 0, seed: seed + 3, lift: [0, 0.03], layer: 'decks', swatch: () => 'second', mirrored: true })
  coat(ship, hull, along, [2], { size, slant: 0.7, seed: seed + 4, swatch: dusky, mirrored: true })
  plating(ship, hull, { side: 3, along, size: size * 0.9, seed: seed + 5, swatch: mostly('dark', 'second', 0.3, 0.3) })
  // The leading edge is a line of light behind gold teeth.
  for (const across of [0.5]) addStrip(ship, hull, { side: 7, across, along: [from + 0.5, to - 0.4], width: 0.16, lift: 0.08 })
  ship.add('metal', evenly(from + 0.8, to - 0.6, Math.round((to - from) / 1.1)).map((y) => {
    const { point, normal } = hull.skin.frame(...hull.spot(y, 7, 0.5))
    return block(0.9 * (0.5 + 0.5 * Math.min(1, (y + 21) / 14)), 0.16, 0.3, 0.05).applyMatrix4(planted(normal, point.addScaledVector(normal, 0.12), at(0, 1, 0)))
  }), { color: GOLD })
  // Tall narrow windows between slim ribs
  for (const across of [0.36, 0.45, 0.54, 0.63]) addWindows(ship, hull, { side: 1, across, along: [from + 1.4, to - 0.8], step: 0.86, size: [0.62, 0.13], lift: 0.06, asleep: 0.3, fitting: { mirrored: true } })
  ship.add('metal', evenly(0.32, 0.72, 5).map((across) => pipe(evenly(from + 0.9, to - 0.5, 5).map((y) => hull.skin.raised(() => 0.1).at(...hull.spot(y, 1, across))), 0.07, 5)), { color: GOLD, mirrored: true })
}

function addCrown(ship: HullBox, top: number, seed: number): HullBox {
  const horn = hornOf(top)
  const along: [number, number] = [8.4, top]
  const tip = top - 4.4
  const golden: typeof bronze = (place) => (place.u > tip ? 'accent' : bronze(place))
  ship.add('works', horn.core(8.5, top - 0.1, 0.14, 14), { color: TONE.gunmetal })
  coat(ship, horn, along, [0, 1, 2, 3], { size: 2.5, slant: 0.8, seed, lift: [0.1, 0.28], swatch: golden })
  plating(ship, horn, { side: 4, along, size: 2.6, seed: seed + 9, swatch: dusky })
  plating(ship, horn, { side: 5, along: [8.8, top - 5], across: [0.1, 0.9], size: 8, calm: 1, busy: 0, seed: seed + 10, lift: [0, 0.03], layer: 'decks', swatch: () => 'dark' })
  for (const y of [11.9, 12.3, 12.7, 13.4]) {
    ship.add('glow', evenly(0.12, 0.88, 9).map((across) => {
      const { point, normal } = horn.skin.raised(() => 0.3).frame(...horn.spot(y, 1, across))
      return block(0.2, 0.2, 0.05, 0.01).applyMatrix4(planted(at(0, 1, 0), point, normal))
    }), { color: LAMP.cabin })
  }
  return ship
}

/** A round window on each flank of the nave, tall as three decks. */
function addRose(ship: HullBox): void {
  const place = fixtureAt(nave.skin, nave.spot(3.2, 1, 0.52), 0.12).multiply(planted(at(0, 0, 1), at(0, 0, 0), at(0, -1, 0)))
  const set = (parts: BufferGeometry[]) => parts.map((part) => part.applyMatrix4(place))
  ship.add('metal', set([hoop([[-0.1, 1.42], [-0.1, 1.72], [0.22, 1.66], [0.22, 1.42]], 32)]), { color: GOLD, mirrored: true })
  ship.add('metal', set([hoop([[-0.1, 0.52], [-0.1, 0.66], [0.18, 0.64], [0.18, 0.52]], 24)]), { color: GOLD, mirrored: true })
  ship.add('metal', set(evenly(0, Math.PI * 2, 12).slice(1).map((angle) => block(0.09, 0.9, 0.16, 0.02).translate(0, 1.04, 0.08).rotateZ(angle))), { color: GOLD, mirrored: true })
  ship.add('glow', set([turned([[-0.12, 1.44], [0.01, 1.44], [0.02, 0.02]], 32)]), { color: '#c98a4a', mirrored: true })
}

function addButtresses(ship: HullBox): void {
  ship.add('works', pylon.core(-9.2, 11.2, 0.1, 14), { color: TONE.gunmetal, mirrored: true })
  const tones: typeof bronze = (place) => (place.u > 8.6 || place.u < -6.6 ? 'accent' : bronze(place))
  coat(ship, pylon, [-9.3, 11.3], [0, 1, 2], { size: 2.3, slant: 0.6, seed: 541, lift: [0.08, 0.2], swatch: tones, mirrored: true })
  coat(ship, pylon, [-9.3, 11.3], [3, 4, 5], { size: 2.6, slant: -0.4, busy: 0.2, seed: 551, lift: [0.06, 0.14], swatch: dusky, mirrored: true })
  // Flying buttresses, two and two
  for (const y of [-4, -0.4, 2.4, 6]) {
    ship.add('works', beam(at(1.9, y + 1.5, 0), at(4.4, y, -0.2), 1.1, 0.5), { color: TONE.steel, mirrored: true })
    ship.add('metal', beam(at(1.9, y + 1.95, 0), at(4.4, y + 0.4, -0.2), 0.24, 0.16), { color: GOLD, mirrored: true })
  }
  for (const y of evenly(-2.4, 5.2, 4)) ship.add('glow', block(0.05, 0.5, 0.12, 0.01).translate(5.42, y, -1.1), { color: LAMP.drive, mirrored: true })
}

function addCore(ship: HullBox): void {
  ship.add('works', spine.core(-12.4, 8.2, 0.05, 12), { color: TONE.gunmetal })
  // Light in the gaps between the blocks
  for (const y of [-2.9, 8]) {
    ship.add('glow', block(2.8, 0.34, 5, 0.1).translate(0, y, 0.2), { color: '#4d9fea' })
    for (const [x, z] of [[1.5, -1.8], [1.6, 1.3], [0.7, 3]] as const) ship.add('metal', block(0.42, 1.3, 0.6, 0.08).translate(x, y, z), { color: TONE.titanium, mirrored: true })
  }
  // An arc burns between the horns.
  ship.add('glow', block(0.2, 8.6, 0.2, 0.05).translate(0, 12.6, -0.3), { color: '#bfe2ff' })
  for (const y of [9, 10.8, 12.6, 14.4]) ship.add('metal', block(1.5, 0.32, 2.2, 0.08).translate(0, y, -0.3), { color: y > 12 ? GOLD : TONE.steel })
}

export function buildObelisk(): HullModel {
  const model = createModel()
  const { ship } = model
  addCore(ship)
  addBody(ship, blade, [-20.6, -3.5], 2.7, 501)
  addBody(ship, nave, [-2.3, 7.5], 2.6, 521)
  addRose(ship)
  ship.join(addCrown(new Assembly<HullLayer>(), 21.6, 561)).join(addCrown(new Assembly<HullLayer>(), 18.4, 581).mirror())
  addButtresses(ship)
  addMast(ship, at(1.75, 20.6, -2.4), 3.4, { bars: 3, width: 0.045 })
  addMast(ship, at(4.9, 11, 0.9), 2.6, { bars: 2, width: 0.04 })
  addMast(ship, at(-4.9, 11, 0.9), 2.6, { bars: 2, width: 0.04 })
  // Engines, one above the other
  for (const [y, radius] of [[-9, 0.62], [-5.6, 0.85], [-0.6, 1.2], [3.1, 1.5], [6.3, 1.05]] as const) {
    const { z } = (y < -3 ? blade : nave).skin.at(y, 3.5)
    addSeat(model, new Vector3(0, y, z + 0.5), radius, { sides: 12 })
  }
  for (const { place, size } of turretPlaces(SHIPS.obelisk.hardpoints)) turretFoot(ship, place, size)
  ship.add('paint', block(0.5, 1.2, 0.5, 0.1).translate(0, -21, -2.9), { swatch: SWATCH.accent })
  return model
}
