import { MathUtils, type Vector3 } from 'three'
import { LOOT_COLORS } from '../../../content/looks.ts'
import { addMast, addNozzle, addStrip, addWindows, at, createModel, type HullBox, type HullModel, LAMP, type Tones } from '../hulls/fittings.ts'
import { evenly } from '../kit/cladding.ts'
import { createDice } from '../kit/dice.ts'
import { limbAlong, lying, scaled, symmetric } from '../kit/hull.ts'
import { beam, block, pipe, turned } from '../kit/parts.ts'
import { plating } from '../kit/plating.ts'
import { TONE } from '../kit/tones.ts'

// A trader in love with everything that glitters. The ship is a shell that grew with the
// treasure in it, one chamber after another, and like its model in the sea it swims backwards.

/** How much wider the shell gets with every radian, and how far it has come around. */
const GROWTH = Math.log(3) / (Math.PI * 2)
const TURNS = 1.86 * Math.PI * 2
const REACH = 12.4
const SEED = REACH * Math.exp(-GROWTH * TURNS)
/** Brings the middle of the shell to the middle of the ship. */
const MIDDLE = at(0, 3.9, 3)

const spiral = Array.from({ length: 72 }, (_, i) => {
  const angle = (TURNS * i) / 71
  const radius = SEED * Math.exp(GROWTH * angle)
  const turn = Math.PI + TURNS - angle
  return at(0, Math.cos(turn) * radius, Math.sin(turn) * radius).add(MIDDLE)
})
const CHAMBER = symmetric([[0.36, 0.52], [0.52, 0.32], [0.6, 0], [0.5, -0.3], [0.24, -0.47]])
/** Along this curve the shell grows as evenly as its length. */
const widthAt = (share: number): number => MathUtils.lerp(SEED, REACH, share)
const shell = limbAlong(spiral, (place: Vector3) => place.clone().sub(MIDDLE), (share) => scaled(CHAMBER, widthAt(share)))

/** The angle by which the shell has come around at a place, for stripes that widen like everything else. */
const angleAt = (u: number): number => Math.log(widthAt(u / shell.length) / SEED) / GROWTH
const STRIPE = 0.36

/** Black flames on a white shell, all from its back down to the middle of its sides. */
const striped = (reach: number): Tones => ({ u, across, dice }) => {
  const stripe = Math.floor(angleAt(u) / STRIPE)
  if (stripe % 2 && across < reach) return 'second'
  return dice() < 0.07 ? 'accent' : 'main'
}

export const MAGPIE_BEACONS = [at(0, 14.6, 3), at(5, -9, 5), at(-5, -9, 5)]

export function buildMagpie(): HullModel {
  const model = createModel()
  addShell(model.ship)
  addMouth(model)
  addTower(model.ship)
  return model
}

function addShell(ship: HullBox): void {
  const { length } = shell
  ship.add('works', shell.core(0.3, length - 0.5, 0.2, 40), { color: TONE.gunmetal })
  // The older a chamber, the smaller its plates
  const ages = [[0.06, 0.18, 1.4], [0.18, 0.4, 2.2], [0.4, 0.68, 3.2], [0.68, 0.995, 4.4]] as const
  ages.forEach(([from, to, size], i) => {
    const along = [from * length, to * length] as const
    const style = { along, size, calm: 0.4, lift: [0.1, 0.12 + i * 0.05] as const, mirrored: true }
    if (i > 1) plating(ship, shell, { ...style, side: 0, busy: 0.2, seed: 3 + i, swatch: striped(2) })
    plating(ship, shell, { ...style, side: 1, busy: 0.3, seed: 13 + i, swatch: striped(2) })
    plating(ship, shell, { ...style, side: 2, busy: 0.25, seed: 23 + i, swatch: striped(0.5) })
    if (i > 2) plating(ship, shell, { ...style, side: 3, busy: 0.2, seed: 33 + i, swatch: () => 'main' })
    if (i > 1) plating(ship, shell, { side: 9, along, size, busy: 0.3, seed: 43 + i, swatch: striped(2) })
  })
  for (const [across, from] of [[0.7, 0.3], [0.86, 0.46]] as const) addWindows(ship, shell, { side: 1, across, along: [from * length, length * 0.97], step: 1.5, size: [0.62, 0.4], lift: 0.42, asleep: 0.35, fitting: { mirrored: true } })
  addStrip(ship, shell, { side: 3, across: 0.2, along: [length * 0.45, length * 0.98], width: 0.16, lift: 0.3, fitting: { mirrored: true } })
}

function addMouth(model: HullModel): void {
  const { ship } = model
  const { length } = shell
  const rim = shell.raised(() => 0.35)
  for (let side = 0; side < 10; side++) {
    const [from, to] = [0, 1].map((across) => rim.skin.at(...rim.spot(length - 0.2, side, across)))
    ship.add('paint', beam(from, to, 0.8, 1.6), { swatch: 1 })
  }
  const heart = spiral[spiral.length - 1]
  ship.add('metal', turned([[-0.8, 5.6], [-0.4, 5.4], [-0.3, 0.2]], 20).scale(1.12, 0.94, 1).translate(heart.x, heart.y + 0.1, heart.z), { color: TONE.soot })
  // The hold is so full that it glitters through the hatches
  const dice = createDice(77)
  for (let i = 0; i < 26; i++) {
    const angle = dice() * Math.PI * 2
    const away = 3.7 + dice() * 1.5
    ship.add('glow', block(0.3 + dice() * 0.5, 0.3 + dice() * 0.5, 0.8, 0.08).rotateZ(dice() * 3).translate(heart.x + Math.cos(angle) * away * 1.1, heart.y + Math.sin(angle) * away * 0.92, heart.z + 0.2), { color: i % 3 ? LOOT_COLORS.crystal : LOOT_COLORS.ice })
  }
  addNozzle(model, heart.clone().add(at(0, 0.3, 1.4)), 2.2, { sides: 16 })
  addNozzle(model, heart.clone().add(at(3.9, 0.2, 1)), 1, { sides: 10, mirrored: true })
  // Feelers trail behind the mouth
  for (const [i, x] of [1.4, 3.4, 5.2].entries()) {
    const root = heart.clone().add(at(x, i === 1 ? -5 : 4.2 - i, 0.4))
    const tip = root.clone().add(at(x * 0.5, i === 1 ? -3.4 : 1.6, 13 + i * 2))
    ship.add('metal', pipe([root, root.clone().add(at(x * 0.4, i === 1 ? -2.6 : 1.8, 5)), tip], 0.17), { color: TONE.titanium, mirrored: true })
    ship.add('glow', block(0.42, 0.42, 0.9, 0.08).translate(tip.x, tip.y, tip.z), { color: LAMP.drive, mirrored: true })
  }
}

const TOWER = symmetric([[1.3, 1.5], [1.9, 0.9], [2.2, -1.6]])
const tower = lying([
  { at: -1.4, outline: scaled(TOWER, 0.7, 0.6), shift: [0, 12.2] },
  { at: 0.4, outline: TOWER, shift: [0, 12.6] },
  { at: 5, outline: scaled(TOWER, 1.05), shift: [0, 12.4] },
  { at: 7, outline: scaled(TOWER, 0.7, 0.7), shift: [0, 11.6] },
])

/** The skipper sits on top and pretends to steer. */
function addTower(ship: HullBox): void {
  ship.add('works', tower.core(-1.3, 6.9, 0.06, 5), { color: TONE.gunmetal })
  for (const [side, seed] of [[0, 61], [1, 63]] as const) plating(ship, tower, { side, along: [-1.3, 6.9], size: 2.4, busy: 0.3, seed, swatch: () => 'main', mirrored: true })
  plating(ship, tower, { side: 5, along: [-1.3, 6.9], size: 2.6, busy: 0.5, seed: 67, swatch: () => 'second' })
  ship.add('glow', evenly(-1.1, 1.1, 5).map((x) => block(0.36, 0.5, 0.2, 0.04).translate(x, 13, -0.7 + Math.abs(x) * 0.16)), { color: LAMP.cabin })
  addMast(ship, at(0.7, 13.8, 3.6), 5, { bars: 3, width: 0.1 })
}
