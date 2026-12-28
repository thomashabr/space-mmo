import { type BufferGeometry, MathUtils, Matrix4 } from 'three'
import { SHIPS } from '../../../sim/config.ts'
import { evenly } from '../kit/cladding.ts'
import { type Corner, limbAlong, rounded, scaled } from '../kit/hull.ts'
import { coreOf } from '../kit/loft.ts'
import { hoop, pipe, turned } from '../kit/parts.ts'
import { plating } from '../kit/plating.ts'
import { curve, type Section } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'
import { addNozzle, addSeat, addWindows, at, coat, createModel, type HullBox, type HullModel, LAMP, mostly, planted, turretFoot, turretPlaces } from './fittings.ts'

// Nobody knows who built it. A shell that overlaps like an armadillo, five arms, and a small
// star held between them.

const ARMS = 5
const SIDES = ARMS * 2
const SHAPE = curve([
  [0.6, 3.9], [2.4, 5.5], [5.4, 6.9], [9.8, 7.4], [14.8, 6.5], [19, 4.7], [22.2, 3],
])
const sectionAt = (z: number): Section => {
  const [radius] = SHAPE(z)
  return { x: 0, y: 0, width: radius, top: radius * 1.04, bottom: radius * 0.96, edge: 1 }
}
/** Seams of the overlapping rows */
const ROWS = [0.8, 3.6, 7, 10.8, 14.6, 18.2, 21.8]

const CLAW: Corner[] = [[-0.6, 0.86], [0.6, 0.86], [1.2, 0.1], [0.86, -0.8], [-0.86, -0.8], [-1.2, 0.1]]
/** Distance from the axis, and position along it. */
const REACH: readonly (readonly [number, number])[] = [[5.2, 5], [8, 0.4], [10, -6], [9.6, -13.4], [7, -20.2], [3.4, -25]]
const arm = limbAlong(REACH.map(([radius, z]) => at(0, radius, z)), at(0, 1, 0), (share) => {
  const size = 2.3 * (1 - share) ** 0.72 + 0.26
  return scaled(CLAW, size * 0.9, size * 1.12)
})

function addShell(ship: HullBox): void {
  const bare = rounded(sectionAt, SIDES)
  ship.add('works', coreOf(bare.skin, 0.8, 22, 0.3, 30, 40), { color: TONE.gunmetal })
  // Every row starts under the one before it and rises towards its end.
  ROWS.slice(1).forEach((to, row) => {
    const from = ROWS[row]
    const rising = rounded(sectionAt, SIDES, (z) => MathUtils.mapLinear(z, from, to, 0, 0.62))
    for (let side = 0; side < SIDES; side++) {
      const seed = 601 + row * 40 + side * 3
      const open = row === 3 && side % 2 === 1
      if (open) {
        plating(ship, bare, { side, along: [from + 0.2, to], across: [0.08, 0.92], size: 9, calm: 1, busy: 0, seed, lift: [0, 0.04], layer: 'decks', swatch: () => 'second' })
        addWindows(ship, bare, { side, across: 0.3, along: [from + 0.7, to - 0.3], step: 0.4, size: [0.2, 0.14], lift: 0.08 })
        addWindows(ship, bare, { side, across: 0.62, along: [from + 0.7, to - 0.3], step: 0.4, size: [0.2, 0.14], lift: 0.08 })
        continue
      }
      plating(ship, rising, { side, along: [from, to + 0.25], size: row < 5 ? 3.4 : 2.6, calm: 0.7, slant: 0.5, busy: 0.3, seed, lift: [0.04, 0.12], swatch: mostly('main', 'second', 0.26, 0.02) })
    }
  })
  // Light leaks out where the rows meet.
  ROWS.slice(1, -1).forEach((z) => {
    const radius = SHAPE(z + 0.4)[0]
    ship.add('glow', hoop([[z + 0.3, radius - 0.3], [z + 0.3, radius + 0.1], [z + 0.44, radius + 0.1], [z + 0.44, radius - 0.3]], 60), { color: '#1f8f8a' })
  })
  // Spines along the ridge between the arms
  for (const [z, height] of [[5.8, 2.6], [9.6, 3.4], [13.4, 2.8], [17, 2]] as const) {
    const radius = SHAPE(z)[0]
    const spine = turned([[0, 0.42], [height * 0.5, 0.26], [height, 0.02]], 8).scale(0.4, 1, 1).applyMatrix4(planted(at(0, 0.62, 0.78).normalize(), at(0, radius + 0.3, z), at(0, 0.78, -0.62)).multiply(new Matrix4().makeRotationX(-Math.PI / 2)))
    ship.add('metal', spine.rotateZ(Math.PI / ARMS), { color: '#56516e', copies: ARMS })
  }
}

function addArms(ship: HullBox): void {
  const fitting = { copies: ARMS }
  ship.add('works', arm.core(0, arm.length - 0.05, 0.12, 34), { color: TONE.gunmetal, ...fitting })
  const joints = Array.from({ length: 12 }, (_, i) => 0.6 + (arm.length - 1) * (i / 11) ** 0.9)
  joints.slice(1).forEach((to, i) => {
    const from = joints[i]
    const size = 1 - i * 0.068
    const along: [number, number] = [from + 0.14 * size, to - 0.14 * size]
    const overlapping = arm.raised((u) => MathUtils.mapLinear(u, from, to, 0.02, 0.3 * size))
    const tone = i > 9 ? mostly('accent', 'main', 0.1) : mostly('main', 'second', 0.3)
    coat(ship, overlapping, along, [0, 1, 5], { size: 2.6 * size + 0.5, slant: 0.4 * size, seed: 701 + i * 11, busy: 0.36 * size, lift: [0.05, 0.13], swatch: tone, ...fitting })
    coat(ship, arm, along, [2, 4], { size: 2.4 * size + 0.4, busy: 0, seed: 741 + i * 11, lift: [0.04, 0.09], swatch: mostly('second', 'dark', 0.4), ...fitting })
    if (i > 9) return
    const middle = arm.skin.at(to, 0.5).add(arm.skin.at(to, 3.5)).multiplyScalar(0.5)
    const forward = arm.skin.at(to + 0.05, 0.5).sub(arm.skin.at(to - 0.05, 0.5)).normalize()
    const joint: BufferGeometry[] = [turned([[-0.16, 1.05 * size], [-0.1, 1.2 * size], [0.1, 1.2 * size], [0.16, 1.05 * size]], 14)]
    ship.add('metal', joint.map((part) => part.lookAt(forward).translate(middle.x, middle.y, middle.z)), { color: TONE.graphite, ...fitting })
  })
  // The inner side is a row of emitters that hold the star.
  evenly(5, arm.length - 1.6, 11).forEach((meters) => {
    const { point, normal } = arm.skin.frame(meters, 3.5)
    const size = 0.78 - meters * 0.017
    const place = planted(normal, point, at(1, 0, 0)).multiply(new Matrix4().makeRotationX(-Math.PI / 2))
    ship.add('metal', turned([[0, size * 1.25], [0.2, size * 1.2], [0.24, size * 0.9]], 14).applyMatrix4(place), { color: TONE.graphite, ...fitting })
    ship.add('glow', turned([[0.2, size * 0.92], [0.3, size * 0.7], [0.32, 0.02]], 14).applyMatrix4(place), { color: '#7ff2e4', ...fitting })
  })
  for (const side of [1.96, 5.04]) ship.add('metal', pipe([2.4, 6, 11, 16].map((meters) => arm.skin.raised(() => 0.16).at(meters, side)), 0.12), { color: TONE.copper, ...fitting })
  // Shoulders
  ship.add('works', turned([[-2.2, 1], [-2.1, 1.7], [2.1, 1.7], [2.2, 1]], 16).rotateY(Math.PI / 2).translate(0, 5.8, 4.4), { color: TONE.steel, ...fitting })
}

/** The star itself, and the cage that feeds from it */
const STAR = -4.4
function addStar(ship: HullBox): void {
  ship.add('glow', turned(evenly(0, 1, 14).map((t) => [STAR - Math.cos(t * Math.PI) * 2.5, Math.max(0.02, Math.sin(t * Math.PI) * 2.5)] as const), 30), { color: '#eafffb' })
  for (const [z, radius] of [[-1.9, 3], [0, 3.3], [1.4, 3.6]] as const) ship.add('metal', hoop([[STAR + z - 0.2, radius - 0.3], [STAR + z - 0.2, radius], [STAR + z + 0.2, radius], [STAR + z + 0.2, radius - 0.3]], 32), { color: TONE.titanium })
  for (let i = 0; i < ARMS; i++) {
    const angle = MathUtils.degToRad(54 + i * 72)
    const [x, y] = [Math.cos(angle), Math.sin(angle)]
    ship.add('metal', pipe([at(x * 2.8, y * 2.8, STAR - 2), at(x * 3.2, y * 3.2, STAR), at(x * 3.5, y * 3.5, STAR + 1.6), at(x * 3.7, y * 3.7, 1.2)], 0.16), { color: TONE.steel })
  }
  ship.add('works', turned([[-0.6, 1.2], [-0.4, 3.8], [1, 4.3], [1.4, 3.6]], 24), { color: TONE.steel })
  ship.add('glow', turned([[-0.62, 0.02], [-0.66, 1.1], [-0.5, 1.3]], 24), { color: '#7ff2e4' })
}

export function buildKraken(): HullModel {
  const model = createModel()
  const { ship } = model
  addShell(ship)
  addArms(ship)
  addStar(ship)
  addSeat(model, at(0, 0, 22.4), 2.6, { sides: 20 })
  for (let i = 0; i < ARMS; i++) {
    const angle = MathUtils.degToRad(54 + i * 72)
    addNozzle(model, at(Math.cos(angle) * 4.5, Math.sin(angle) * 4.5, 20.6), 0.7, { sides: 10 })
  }
  for (const { place, size } of turretPlaces(SHIPS.kraken.hardpoints)) turretFoot(ship, place, size)
  ship.add('glow', turned([[0, 0.16], [0.1, 0.1]], 8).translate(0, 8.4, 9.8), { color: LAMP.port })
  return model
}
