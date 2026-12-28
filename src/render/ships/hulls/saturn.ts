import { MathUtils, Vector3 } from 'three'
import { SHIPS } from '../../../sim/config.ts'
import { evenly } from '../kit/cladding.ts'
import { type Corner, limbAlong, ring, rounded, scaled, symmetric } from '../kit/hull.ts'
import { coreOf } from '../kit/loft.ts'
import { beam, block, hoop, pipe, turned } from '../kit/parts.ts'
import { plating, SWATCH } from '../kit/plating.ts'
import { curve, type Section } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'
import { addMast, addNozzle, addSeat, addStrip, addWindows, at, coat, createModel, type HullBox, type HullModel, LAMP, mostly, planted, turretFoot, turretPlaces } from './fittings.ts'

// A slim white needle hanging in a huge ring. The ring is the drive: its inner side burns,
// and it is far heavier at the bottom, where the people live.

const RADIUS = 12.2
const BRASS = '#b48a48'
/** Towards the stern, and outwards. */
const RIM: Corner[] = [[-1.5, 1.4], [1.5, 1.4], [2.4, 0.5], [2.4, -0.4], [1.4, -1.2], [-1.4, -1.2], [-2.4, -0.4], [-2.4, 0.5]]
const ARC = 120
const JOINTS = [90, 210, 330]
/** Bare joints between the arcs, half of their size in degrees. */
const JOINT = 7

/** 0 at the top, 1 at the bottom. */
const weightAt = (degrees: number): number => (0.5 - 0.5 * Math.sin(MathUtils.degToRad(degrees))) ** 1.4
const rim = ring(RADIUS, (degrees) => {
  const weight = weightAt(degrees)
  return scaled(RIM, MathUtils.lerp(0.72, 1.7, weight), MathUtils.lerp(0.8, 1.5, weight), [0, weight * 0.5])
})

const SHAPE = curve([
  [-19.4, 0.5, 0.5, 0.5, 1],
  [-17.4, 1.55, 1.4, 1.4, 1],
  [-13, 2.5, 2, 2.3, 0.86],
  [-8, 2.2, 2.1, 2.4, 0.8],
  [-4.6, 1.5, 1.4, 1.5, 0.9],
  [4.6, 1.6, 1.5, 1.6, 0.9],
  [8.2, 2.7, 2.5, 2.7, 0.8],
  [13.4, 2.6, 2.4, 2.6, 0.8],
  [16, 2.1, 2, 2.1, 1],
])
const sectionAt = (z: number): Section => {
  const [width, top, bottom, edge] = SHAPE(z)
  return { x: 0, y: 0, width, top, bottom, edge }
}
const SIDES = 8
const body = rounded(sectionAt, SIDES)

function addRing(ship: HullBox): void {
  ship.add('metal', hoop([[-0.9, RADIUS - 0.7], [-0.9, RADIUS + 0.7], [0.9, RADIUS + 0.7], [0.9, RADIUS - 0.7]], 90), { color: TONE.graphite })
  JOINTS.forEach((joint, arc) => {
    const [from, to] = [joint + JOINT, joint + ARC - JOINT]
    ship.add('works', rim.core(from, to, 0.16, 30), { color: TONE.gunmetal })
    const seed = 301 + arc * 40
    const white = mostly('main', 'second', 0.16, 0.02)
    // Outer face: armor on both edges, decks between them
    plating(ship, rim, { side: 0, along: [from, to], across: [0, 0.34], size: 3, slant: 0.5, seed, swatch: white })
    plating(ship, rim, { side: 0, along: [from, to], across: [0.66, 1], size: 3, slant: -0.5, seed: seed + 1, swatch: white })
    plating(ship, rim, { side: 0, along: [from + 1, to - 1], across: [0.36, 0.64], size: 7, calm: 1, busy: 0, seed: seed + 2, lift: [-0.06, 0], layer: 'decks', swatch: () => 'second' })
    coat(ship, rim, [from, to], [1, 7], { size: 3.2, slant: 1.1, seed: seed + 3, lift: [0.1, 0.26], swatch: white })
    // Front and back
    for (const side of [2, 6]) plating(ship, rim, { side, along: [from, to], size: 7, calm: 1, busy: 0, seed: seed + 5 + side, lift: [0.03, 0.06], layer: 'decks', swatch: () => 'main' })
    coat(ship, rim, [from, to], [3, 5], { size: 3, slant: 0.8, seed: seed + 9, swatch: mostly('second', 'accent', 0.22, 0.05) })
    // The burning inner side, crossed by ribs
    plating(ship, rim, { side: 4, along: [from, to], across: [0, 0.22], size: 3, busy: 0, seed: seed + 11, swatch: () => 'dark' })
    plating(ship, rim, { side: 4, along: [from, to], across: [0.78, 1], size: 3, busy: 0, seed: seed + 12, swatch: () => 'dark' })
    for (const across of [0.36, 0.5, 0.64]) {
      for (const [a, b] of pairs(evenly(from + 1, to - 1, 9))) addStrip(ship, rim, { side: 4, across, along: [a + 0.8, b - 0.8], width: across === 0.5 ? 0.42 : 0.12, lift: 0.05 })
    }
    for (const degrees of evenly(from + 1, to - 1, 9)) ship.add('metal', rib(degrees), { color: TONE.titanium })
    for (const across of [0.42, 0.58]) addWindows(ship, rim, { side: 0, across, along: [from + 3, to - 3], step: 1.9, size: [0.22, 0.12], asleep: 0.4 })
  })
}

const pairs = (values: readonly number[]): [number, number][] => values.slice(1).map((value, i) => [values[i], value])

/** A clamp across the glowing side of the ring. */
function rib(degrees: number) {
  const { point, normal } = rim.skin.frame(...rim.spot(degrees, 4, 0.5))
  const width = 3 * MathUtils.lerp(0.72, 1.7, weightAt(degrees))
  return block(0.34, 0.3, width, 0.06).applyMatrix4(planted(normal, point, at(0, 0, -1)))
}

function addJoints(model: HullModel): void {
  const { ship } = model
  JOINTS.forEach((degrees, i) => {
    const angle = MathUtils.degToRad(degrees)
    const out = at(Math.cos(angle), Math.sin(angle), 0)
    const heavy = MathUtils.lerp(0.85, 1.35, weightAt(degrees))
    const turned90 = angle - Math.PI / 2
    const place = (x: number, y: number, z: number) => out.clone().multiplyScalar(RADIUS + y).addScaledVector(at(-out.y, out.x, 0), x).setZ(z)
    ship.add('works', block(2.8 * heavy, 3 * heavy, 3.4 * heavy, 0.2).translate(0, RADIUS, 0).rotateZ(turned90), { color: TONE.steel })
    ship.add('paint', block(2.2 * heavy, 0.4, 3.8 * heavy, 0.14).translate(0, RADIUS + 1.6 * heavy, 0).rotateZ(turned90), { swatch: SWATCH.accent })
    ship.add('paint', [-1, 1].map((side) => block(0.36, 1.7 * heavy, 3 * heavy, 0.12).translate(side * 1.5 * heavy, RADIUS + 0.5, 0).rotateZ(turned90)), { swatch: SWATCH.main })
    addSeat(model, place(0, 0, 2 * heavy), 0.95 * heavy, { sides: 12 })
    // Lances reach forward from the lower joints, a fin crowns the upper one.
    if (i > 0) {
      const tip = place(0, 0.2, -15.5 + i * 1.6)
      ship.add('paint', beam(place(0, 0.2, -1.6), place(0, 0.2, -8.5), 1, 1.25), { swatch: SWATCH.main })
      ship.add('works', beam(place(0, 0.2, -1.6), place(0, 0.2, -9.6), 0.74, 0.8), { color: TONE.steel })
      ship.add('metal', beam(place(0, 0.2, -9), tip, 0.3, 0.3), { color: BRASS })
      ship.add('metal', [-9.4, -10.4, -11.3].map((z) => turned([[-0.12, 0.3], [-0.1, 0.46], [0.1, 0.46], [0.12, 0.3]], 14).applyMatrix4(planted(at(0, 1, 0), place(0, 0.2, z)))), { color: TONE.titanium })
      ship.add('glow', block(0.18, 0.18, 0.5, 0.04).translate(...tip.toArray()), { color: LAMP.drive })
    } else {
      ship.add('paint', beam(place(0, 1.4, 0.6), place(0, 4.2, 2.6), 0.4, 2.2), { swatch: SWATCH.main })
      addMast(ship, place(0, 3.6, 2.4), 3.6, { bars: 3 })
    }
    addSpoke(ship, out, 351 + i * 9)
  })
}

function addSpoke(ship: HullBox, out: Vector3, seed: number): void {
  const spoke = limbAlong([out.clone().multiplyScalar(1.1), out.clone().multiplyScalar(6), out.clone().multiplyScalar(RADIUS - 0.8)], at(0, 0, -1), (share) =>
    scaled(symmetric([[0.34, 1.6], [0.62, 0.8], [0.62, -0.9], [0.34, -1.9]]), 1.25 - share * 0.4, 1.4 - share * 0.6),
  )
  const reach: [number, number] = [0.6, spoke.length - 0.5]
  ship.add('works', spoke.core(0, spoke.length, 0.06, 8), { color: TONE.gunmetal })
  coat(ship, spoke, reach, [1, 5], { size: 2.6, slant: 0.5, seed, lift: [0.06, 0.14], swatch: mostly('main', 'accent', 0.14, 0.08) })
  coat(ship, spoke, reach, [0, 2, 4, 6], { size: 2.6, slant: 0.3, busy: 0, seed: seed + 3, lift: [0.05, 0.1], swatch: mostly('main', 'second', 0.4) })
  const beside = at(-out.y, out.x, 0)
  for (const side of [-1, 1]) {
    const line = [1.8, 4, 7.6, 11].map((way, i) => out.clone().multiplyScalar(way).addScaledVector(beside, side * (i === 1 || i === 2 ? 1.2 : 0.8)).setZ(1.3))
    ship.add('metal', pipe(line, 0.11), { color: side > 0 ? TONE.copper : TONE.steel })
  }
}

function addNeedle(model: HullModel): void {
  const { ship } = model
  ship.add('works', coreOf(body.skin, -17.2, 15.9, 0.08, 40, 28), { color: TONE.gunmetal })
  const white = mostly('main', 'second', 0.2, 0.02)
  const all = Array.from({ length: SIDES }, (_, side) => side)
  coat(ship, body, [-17, -4.6], all, { size: 3.2, slant: 0.7, calm: 0.5, seed: 401, lift: [0.06, 0.18], swatch: white })
  coat(ship, body, [4.7, 15.9], all, { size: 3, slant: 0.6, calm: 0.5, seed: 431, lift: [0.08, 0.22], swatch: mostly('main', 'accent', 0.16, 0.03) })
  for (const side of [0, 3]) for (const across of [0.2, 0.5]) addWindows(ship, body, { side, across, along: [-15, -7], step: 0.42, size: [0.22, 0.13], lift: 0.19, asleep: 0.35 })
  // The reactor in the open waist
  for (const z of evenly(-4.2, 4, 9)) ship.add('metal', hoop([[z, 1.1], [z, 2.05], [z + 0.34, 2.05], [z + 0.34, 1.1]], 24), { color: Math.round(z) % 2 ? TONE.titanium : BRASS })
  ship.add('glow', turned([[-4.5, 1.5], [-4.4, 1.62], [4.4, 1.62], [4.5, 1.5]], 28), { color: '#4d9fea' })
  // An observatory for a nose: ribs around a dome of dark glass
  const dome: [number, number][] = evenly(0, 1, 9).map((t) => [-17.1 - Math.sin((t * Math.PI) / 2) * 2.4, Math.max(0.02, Math.cos((t * Math.PI) / 2) * 1.52)])
  ship.add('paint', turned(dome, 24), { swatch: SWATCH.dark })
  ship.add('glow', hoop([[-17.75, 1.2], [-17.75, 1.47], [-17.6, 1.5], [-17.6, 1.2]], 28), { color: LAMP.cabin })
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2
    ship.add('metal', pipe(dome.filter((_, k) => k % 2 === 0).map(([z, radius]) => at(Math.cos(angle) * (radius + 0.03), Math.sin(angle) * (radius + 0.03), z)), 0.045, 5), { color: BRASS })
  }
  ship.add('metal', hoop([[-17.3, 1.5], [-17.3, 1.75], [-16.8, 1.78], [-16.8, 1.5]], 28), { color: BRASS })
  ship.add('metal', hoop([[-18.5, 1.12], [-18.5, 1.22], [-18.38, 1.26], [-18.38, 1.12]], 28), { color: BRASS })
  addMast(ship, at(0, 2, -9), 2.4, { bars: 2 })
  addMast(ship, at(0.9, 2.2, 10), 3.2, { bars: 3 })
  addSeat(model, at(0, 0, 16.2), 1.75, { sides: 18 })
  for (const degrees of [30, 150, 270]) {
    const angle = MathUtils.degToRad(degrees)
    addNozzle(model, at(Math.cos(angle) * 2.5, Math.sin(angle) * 2.5, 15), 0.42, { sides: 8, cowl: false })
  }
}

export function buildSaturn(): HullModel {
  const model = createModel()
  addRing(model.ship)
  addJoints(model)
  addNeedle(model)
  for (const { place, size } of turretPlaces(SHIPS.saturn.hardpoints)) turretFoot(model.ship, place, size)
  return model
}
