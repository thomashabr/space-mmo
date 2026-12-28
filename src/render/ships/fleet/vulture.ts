import { MathUtils, Matrix4, type Vector3 } from 'three'
import { addMast, addNozzle, addStrip, addWindows, at, coat, createModel, type HullBox, type HullModel, mostly, type Tones } from '../hulls/fittings.ts'
import { evenly } from '../kit/cladding.ts'
import { type Corner, limbAlong, lying, scaled, symmetric } from '../kit/hull.ts'
import { beam, block, gunBarrel, hoop, pipe, turned } from '../kit/parts.ts'
import { fixtureAt, plating, SWATCH } from '../kit/plating.ts'
import { curve } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'

// The raider of the pirates: engines nobody asked for, and a neck as high as a house that
// bends over them and comes down in front like a hook. Whatever it steals hangs inside.

/** The middle of the bow the neck describes. */
const HEART = at(0, 0, -3)
const NECK = [at(0, -1, 12), at(0, 6, 9), at(0, 10.5, 1), at(0, 9.5, -8), at(0, 3.5, -14.5), at(0, -4.5, -15.6), at(0, -10.5, -11)]
const PROFILE = symmetric([[0.45, 1], [0.95, 0.45], [1, -0.2], [0.6, -0.85], [0.2, -1]])
const sizeAt = curve([[0, 2.6, 2.6], [0.2, 3.5, 3], [0.45, 3.4, 2.6], [0.7, 2.7, 2.3], [0.85, 1.9, 1.8], [0.95, 0.9, 1], [1, 0.12, 0.12]])
const neck = limbAlong(NECK, (place: Vector3) => place.clone().sub(HEART), (share) => {
  const [wide, high] = sizeAt(share)
  return scaled(PROFILE, wide, high)
})

const BLOCK: Corner[] = symmetric([[2.4, 4.3], [4.5, 2.8], [5.2, 0], [4.3, -3], [2, -4.4]])
const engines = lying([
  { at: 6.4, outline: scaled(BLOCK, 0.72), shift: [0, -2] },
  { at: 8.6, outline: BLOCK, shift: [0, -2] },
  { at: 14.6, outline: scaled(BLOCK, 1.06), shift: [0, -2] },
  { at: 16.4, outline: scaled(BLOCK, 0.9), shift: [0, -2] },
])

/** Every raider has been repaired more often than flown. The beak is always freshly painted. */
const patched: Tones = ({ u, dice }) => {
  if (u > neck.length * 0.86) return 'accent'
  const roll = dice()
  if (roll < 0.05) return null
  return roll < 0.35 ? 'second' : roll < 0.5 ? 'dark' : 'main'
}

export function buildVulture(): HullModel {
  const model = createModel()
  addNeck(model.ship)
  addEngines(model)
  addGuns(model.ship)
  addClaw(model.ship)
  addSalvage(model.ship)
  return model
}

function addNeck(ship: HullBox): void {
  const end = neck.length
  ship.add('works', neck.core(1, end - 0.4, 0.14, 26), { color: TONE.gunmetal })
  coat(ship, neck, [1, end - 0.1], [0, 1], { size: 3.6, slant: 0.8, busy: 0.3, seed: 11, lift: [0.12, 0.36], swatch: patched, mirrored: true })
  coat(ship, neck, [1, end - 0.1], [2, 3], { size: 4.2, slant: -0.6, busy: 0.25, seed: 41, lift: [0.1, 0.3], swatch: patched, mirrored: true })
  plating(ship, neck, { side: 9, along: [2, end - 0.4], size: 3.4, busy: 0.2, seed: 71, swatch: patched })
  plating(ship, neck, { side: 4, along: [4, end - 1], size: 4, busy: 0, seed: 73, swatch: mostly('dark', 'second', 0.3, 0.2) })
  // A ruff of old plates makes it look larger than it is
  for (const [i, u] of evenly(8, 31, 9).entries()) {
    const place = fixtureAt(neck.skin, neck.spot(u, 9, 0.5), 0)
    const height = 2 + 1.7 * Math.sin((i / 9) * Math.PI) + (i % 3) * 0.5
    ship.add('paint', block(0.34, height, 1.9, 0.06, 0.5).applyMatrix4(place.multiply(new Matrix4().makeRotationX(-0.5)).multiply(new Matrix4().makeTranslation(i % 2 ? 0.5 : -0.5, height * 0.4, 0))), { swatch: i % 3 === 1 ? SWATCH.accent : SWATCH.second })
  }
  // Eyes on both sides of the head
  addStrip(ship, neck, { side: 1, across: 0.42, along: [end * 0.74, end * 0.84], width: 0.56, lift: 0.3, fitting: { mirrored: true } })
  addStrip(ship, neck, { side: 1, across: 0.9, along: [end * 0.3, end * 0.7], width: 0.14, lift: 0.34, fitting: { mirrored: true } })
  addWindows(ship, neck, { side: 1, across: 0.64, along: [end * 0.5, end * 0.71], step: 0.9, size: [0.4, 0.26], lift: 0.4, fitting: { mirrored: true } })
}

function addEngines(model: HullModel): void {
  const { ship } = model
  ship.add('works', engines.core(6.6, 16.2, 0.12, 6), { color: TONE.gunmetal })
  coat(ship, engines, [6.6, 16.4], [0, 1, 2, 3], { size: 3.8, slant: 0.5, busy: 0.4, seed: 101, lift: [0.14, 0.4], swatch: mostly('main', 'second', 0.4, 0.08), mirrored: true })
  plating(ship, engines, { side: 4, along: [7, 16], size: 4, seed: 121, swatch: mostly('dark', 'second', 0.4, 0.1) })
  plating(ship, engines, { side: 9, along: [7, 16], size: 4, seed: 123, swatch: mostly('main', 'accent', 0.3) })
  ship.add('metal', turned([[16.2, 4.2], [16.5, 3.8], [16.5, 0.2]], 20).translate(0, -2, 0), { color: TONE.soot })
  addNozzle(model, at(0, -1.2, 17), 2.6, { sides: 18 })
  addNozzle(model, at(3.3, 0.9, 16.8), 0.9, { sides: 9, mirrored: true })
  addNozzle(model, at(1.7, -4.9, 16.6), 0.8, { sides: 9, mirrored: true })
  addMast(ship, at(1.2, 9.4, 4), 6, { bars: 3, width: 0.12 })
}

/** Two cannons from a much larger ship, carried on whatever was at hand. */
function addGuns(ship: HullBox): void {
  ship.add('metal', gunBarrel(11, 0.36, 7).map((part) => part.translate(3.9, -2.4, -13)), { color: TONE.steel, mirrored: true })
  ship.add('works', block(1.7, 1.8, 8, 0.16).translate(4, -2.4, 3.4), { color: TONE.gunmetal, mirrored: true })
  ship.add('paint', block(1.9, 1.2, 5, 0.12, 0.8).translate(4.2, -1.8, 3), { swatch: SWATCH.second, mirrored: true })
  ship.add('metal', [beam(at(3.9, -2.6, -5), at(1.4, 5.8, -6), 0.36, 0.5), beam(at(3.9, -2.2, 0), at(1.6, 7, 0.6), 0.36, 0.5)], { color: TONE.graphite, mirrored: true })
}

/** The crane inside the hook. */
function addClaw(ship: HullBox): void {
  ship.add('metal', pipe([at(0, 7.4, -6), at(0, 4, -6.2), at(0, 0.6, -6)], 0.16), { color: TONE.steel })
  ship.add('works', turned([[-0.8, 0.7], [0.2, 1], [0.8, 0.6]], 10).rotateX(Math.PI / 2).translate(0, 0.4, -6), { color: TONE.steel })
  for (const degrees of [30, 150, 270]) {
    const a = MathUtils.degToRad(degrees)
    const [x, z] = [Math.cos(a), Math.sin(a)]
    ship.add('metal', pipe([at(x * 0.6, 0, z * 0.6 - 6), at(x * 2.4, -1.2, z * 2.4 - 6), at(x * 2.5, -3.2, z * 2.5 - 6), at(x * 0.8, -4.6, z * 0.8 - 6)], 0.26), { color: TONE.titanium })
  }
}

/** Two things that belonged to somebody else: a radiator on one side and a tank on the other. */
function addSalvage(ship: HullBox): void {
  ship.add('metal', [beam(at(-4.6, -1, 9), at(-9.4, -1, 8.4), 0.5, 0.7), beam(at(-4.6, -4, 13), at(-9.4, -3, 12), 0.5, 0.7)], { color: TONE.graphite })
  ship.add('works', block(0.5, 8.4, 9.4, 0.1).translate(-9.6, -1.6, 9.8), { color: TONE.steel })
  ship.add('metal', evenly(-5.4, 2.2, 8).map((y) => block(0.9, 0.16, 9, 0.03).translate(-9.6, y, 9.8)), { color: TONE.steel })
  ship.add('glow', evenly(-4.9, 1.7, 7).map((y) => block(0.7, 0.1, 8.4, 0.02).translate(-9.6, y, 9.8)), { color: '#c8662e' })
  ship.add('paint', turned([[-4.6, 0.2], [-4.2, 1.3], [-3, 2], [3, 2], [4.2, 1.3], [4.6, 0.2]], 16).translate(7, -3.6, 9.4), { swatch: SWATCH.accent })
  ship.add('metal', [-2.6, 0, 2.6].map((z) => hoop([[z - 0.3, 1.9], [z - 0.3, 2.2], [z + 0.3, 2.2], [z + 0.3, 1.9]], 16).translate(7, -3.6, 9.4)), { color: TONE.graphite })
}
