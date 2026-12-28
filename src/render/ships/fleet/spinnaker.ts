import { addNozzle, addStrip, addWindows, at, coat, createModel, type HullBox, type HullModel, LAMP, mostly } from '../hulls/fittings.ts'
import { evenly } from '../kit/cladding.ts'
import { lying, regular, scaled, symmetric } from '../kit/hull.ts'
import { beam, block, gunBarrel, hoop, turned } from '../kit/parts.ts'
import { plating, SWATCH } from '../kit/plating.ts'
import { TONE } from '../kit/tones.ts'

// Vela means sails, and this ship carries the largest one: a mirror of twelve leaves in front
// of a hull as slim as a mast. It catches the light of any star and gives it back as a beam.

const LEAVES = 12
const RIM = 27
/** Seen from behind the sail is a cone that opens towards the bow. */
const leaf = [[-17, RIM], [-9, 14], [-4, 4.6]] as const
const back = lying(leaf.map(([z, radius]) => ({ at: z, outline: regular(LEAVES, radius) })))
/** Its bright side looks ahead, so the outline runs the other way round. */
const front = lying(leaf.map(([z, radius]) => ({ at: z - 0.5, outline: regular(LEAVES, radius).toReversed() })))

const MAST = symmetric([[1.6, 3.1], [3.1, 1.5], [3.1, -1.5], [1.6, -3.1]])
const mast = lying([
  { at: -34, outline: scaled(MAST, 0.3) },
  { at: -27, outline: scaled(MAST, 0.8) },
  { at: -4, outline: MAST },
  { at: 22, outline: scaled(MAST, 1.12) },
  { at: 27, outline: scaled(MAST, 1.5) },
  { at: 38, outline: scaled(MAST, 1.62) },
  { at: 41, outline: scaled(MAST, 1.3) },
])

export function buildSpinnaker(): HullModel {
  const model = createModel()
  addSail(model.ship)
  addMast(model.ship)
  addStern(model)
  return model
}

function addSail(ship: HullBox): void {
  // One leaf is built on the first side and repeated all around, every second one a little shorter
  for (const [side, reach] of [[0, -16.8], [1, -14.6]] as const) {
    const fitting = { copies: LEAVES / 2 }
    plating(ship, back, { side, along: [reach, -4.2], across: [0.04, 0.96], size: 8, calm: 0.6, busy: 0.2, seed: 11 + side, lift: [0.1, 0.26], swatch: mostly('main', 'second', 0.3, 0.04), ...fitting })
    plating(ship, front, { side: LEAVES - 2 - side, along: [reach - 0.5, -4.7], across: [0.03, 0.97], size: 14, calm: 0.8, busy: 0, seed: 17 + side, lift: [0.05, 0.1], swatch: () => 'accent', ...fitting })
    plating(ship, back, { side, along: [reach, -4.2], across: [0.06, 0.94], size: 60, calm: 1, busy: 0, seed: 23 + side, lift: [-0.2, -0.18], swatch: () => 'dark', ...fitting })
  }
  // Ribs between the leaves, with the light that runs down to the mast
  const angle = Math.PI / LEAVES
  const rib = leaf.map(([z, radius]) => at(Math.sin(angle) * radius, Math.cos(angle) * radius, z))
  for (const [from, to] of [[rib[0], rib[1]], [rib[1], rib[2]]]) {
    ship.add('metal', beam(from, to, 0.7, 1.2), { color: TONE.titanium, copies: LEAVES })
    ship.add('glow', beam(from.clone().add(at(0, 0, -0.9)), to.clone().add(at(0, 0, -0.9)), 0.24, 0.24), { color: LAMP.drive, copies: LEAVES })
  }
  ship.add('metal', beam(at(0, 3, 14), at(0, 17, -8.6), 0.3, 0.3), { color: TONE.steel, copies: 6 })
  ship.add('metal', hoop([[-9.4, 13.6], [-9.4, 14.6], [-8.4, 14.6], [-8.4, 13.6]], 48), { color: TONE.graphite })
  ship.add('glow', block(0.6, 0.6, 0.6, 0.08).translate(rib[0].x, rib[0].y, rib[0].z), { color: LAMP.starboard, copies: LEAVES })
}

function addMast(ship: HullBox): void {
  ship.add('works', mast.core(-33.6, 40.6, 0.12, 16), { color: TONE.gunmetal })
  coat(ship, mast, [-33.6, 40.6], [0, 1, 2], { size: 5, calm: 0.5, slant: 0.8, busy: 0.4, seed: 31, swatch: mostly('main', 'second', 0.24, 0.03), mirrored: true })
  plating(ship, mast, { side: 3, along: [-32, 40.6], size: 5, busy: 0.2, seed: 41, swatch: mostly('second', 'dark', 0.4) })
  plating(ship, mast, { side: 7, along: [-32, 40.6], size: 5, busy: 0.4, seed: 43, swatch: mostly('main', 'accent', 0.24) })
  for (const across of [0.3, 0.7]) addWindows(ship, mast, { side: 1, across, along: [-2, 38], step: 1.7, size: [0.6, 0.34], lift: 0.34, asleep: 0.4, fitting: { mirrored: true } })
  addStrip(ship, mast, { side: 0, across: 0.96, along: [-24, 38], width: 0.2, lift: 0.3, fitting: { mirrored: true } })
  // Whatever the sail has caught leaves through these
  ship.add('metal', gunBarrel(15, 0.5, 8).map((part) => part.translate(0, 0, -47)), { color: TONE.titanium })
  for (const [x, y] of [[2.4, 2.6], [2.4, -2.6]] as const) ship.add('metal', gunBarrel(8, 0.3, 5).map((part) => part.translate(x, y, -36)), { color: TONE.steel, mirrored: true })
}

function addStern(model: HullModel): void {
  const { ship } = model
  ship.add('metal', turned([[40.4, 3.6], [41, 3.2], [41, 0.2]], 18), { color: TONE.soot })
  addNozzle(model, at(0, 0, 41.6), 2.2, { sides: 16 })
  for (const [x, y] of [[3.1, 2.6], [3.1, -2.6]] as const) addNozzle(model, at(x, y, 41), 1, { sides: 10, mirrored: true })
  for (const x of evenly(-2, 2, 3)) ship.add('paint', block(0.4, 5, 7, 0.08, 0.7).translate(x, 6.6, 33), { swatch: SWATCH.accent })
}
