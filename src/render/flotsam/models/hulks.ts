import { MathUtils, Vector3 } from 'three'
import { random, randomBetween } from '../../../sim/random.ts'
import { at, type HullBox } from '../../ships/hulls/fittings.ts'
import { clad, evenly, limb } from '../../ships/kit/cladding.ts'
import { coreOf } from '../../ships/kit/loft.ts'
import { beam, block, pipe, turned } from '../../ships/kit/parts.ts'
import { SWATCH } from '../../ships/kit/plating.ts'
import { curve, type Skin } from '../../ships/kit/skin.ts'
import { TONE } from '../../ships/kit/tones.ts'
import { createBuilding } from '../../structures/building.ts'
import { HEAVY } from '../../structures/structure.ts'

// What is left of ships, in meters. Nobody knows whose they were.

/** The same tear on every visit. */
type Luck = { randomState: number }

const bodyOf = (rows: readonly (readonly number[])[], edge: number) => {
  const outline = curve(rows)
  return (z: number) => {
    const [width, height] = outline(z)
    return { x: 0, y: 0, width, top: height, bottom: height * 0.8, edge }
  }
}

/** Armor that thins out towards the tear, the machinery behind it, and whatever was torn off with it. */
function addTorn(hulk: HullBox, skin: Skin, whole: number, tear: number, luck: Luck): void {
  const [low, high] = [Math.min(whole, tear), Math.max(whole, tear)]
  const span = tear - whole
  hulk.add('works', coreOf(skin, low + 0.6, high - Math.abs(span) * 0.12, 1.3, 9, 18), { color: TONE.graphite })
  const rows = evenly(low + 0.6, high, 7)
  clad(hulk, skin, {
    rows,
    columns: evenly(-180, 180, 8),
    style: { ...HEAVY, lift: 0.4, depth: 1.1, gap: 0.16, bevel: 0.16, cut: 1.2, worn: 0.9, step: 6 },
    tone: (row) => {
      const near = 1 - Math.abs((rows[row] + rows[row + 1]) / 2 - tear) / (high - low)
      if (random(luck) < 0.05 + near ** 2.4 * 0.62) return null
      return { swatch: near > 0.7 && random(luck) < 0.7 ? SWATCH.dark : random(luck) < 0.2 ? SWATCH.second : SWATCH.main }
    },
  })
  const inner = skin.raised(() => -1.1)
  const out = Math.sign(span)
  // Bare frames, less and less of them left.
  for (const share of [0.8, 0.96, 1.1]) {
    const start = randomBetween(luck, 0, 360)
    const missing = randomBetween(luck, 30, 70 + share * 90)
    hulk.add('metal', pipe(evenly(start, start + 360 - missing, 12).map((degrees) => inner.at(whole + span * share, degrees)), 0.62, 5), { color: TONE.gunmetal })
  }
  for (const degrees of evenly(0, 324, 9)) {
    const reach = whole + span * randomBetween(luck, 0.92, 1.24)
    hulk.add('metal', beam(inner.at(whole + span * 0.7, degrees), inner.at(reach, degrees + randomBetween(luck, -8, 8)), 0.7, 1.1), { color: TONE.gunmetal })
  }
  for (let i = 0; i < 6; i++) {
    const degrees = randomBetween(luck, 0, 360)
    const root = inner.at(whole + span * 0.85, degrees).lerp(inner.at(whole + span * 0.85, degrees + 180), randomBetween(luck, 0.15, 0.5))
    const swing = at(randomBetween(luck, -5, 5), randomBetween(luck, -5, 5), out * randomBetween(luck, 7, 17))
    const middle = root.clone().addScaledVector(swing, 0.5).add(at(0, randomBetween(luck, -3, 3), 0))
    hulk.add('metal', pipe([root, middle, root.clone().add(swing)], randomBetween(luck, 0.2, 0.55), 5), { color: i % 3 ? TONE.hose : TONE.copper })
  }
  const deck = inner.at(whole + span * 0.86, 0).lerp(inner.at(whole + span * 0.86, 180), 0.5)
  const width = inner.at(whole + span * 0.86, 0).distanceTo(inner.at(whole + span * 0.86, 180))
  hulk.add('works', [-0.2, 0.22].map((height) => block(width * 0.9, 0.6, Math.abs(span) * 0.42, 0.1).translate(deck.x, deck.y + height * width, deck.z + out * 2)), { color: TONE.gunmetal })
}

/** The bow of a small freighter, bridge and all. */
export function buildBow(): HullBox {
  const hulk = createBuilding()
  const luck = { randomState: 61 }
  const skin = limb(at(0, 0, -34), at(0, 0, 34), bodyOf([[0, 1.6, 1.4], [6, 7, 5], [20, 12.5, 9], [44, 15, 11.5], [68, 15.5, 12]], 0.62))
  addTorn(hulk, skin, 0, 58, luck)
  hulk.add('decks', block(9, 5, 11, 0.8, 0.8).translate(0, 12, -2), { swatch: SWATCH.second })
  hulk.add('metal', [block(10.4, 0.7, 12.4, 0.2).translate(0, 14.8, -2), block(1, 6, 1, 0.2).translate(3, 17.6, 1.4)], { color: TONE.gunmetal })
  hulk.add('metal', pipe([at(3, 20, 1.4), at(3.6, 25, 2.8)], 0.16, 5), { color: TONE.steel })
  return hulk
}

/** Two engines and the frame they were bolted to. Half a nozzle is missing. */
export function buildStern(): HullBox {
  const hulk = createBuilding()
  const luck = { randomState: 977 }
  const skin = limb(at(0, 0, 14), at(0, 0, -34), bodyOf([[0, 15, 9.5], [16, 16, 10.5], [36, 13, 9.5], [48, 12, 9]], 0.5))
  addTorn(hulk, skin, 0, 40, luck)
  for (const side of [-1, 1]) {
    const nozzle = turned([[0, 5.2], [1, 6.4], [3.6, 6.2], [9, 7.7], [16, 8.6], [16.3, 8.2], [9, 7.1], [4, 4.6], [3.8, 0.6]], 24)
    hulk.add('metal', nozzle.translate(side * 8.4, 0, 14), { color: side > 0 ? TONE.titanium : TONE.gunmetal })
    hulk.add('metal', [17.4, 21, 24.6].map((z, i) => turned([[z, 6.8 + i * 0.7], [z + 0.1, 7.5 + i * 0.72], [z + 0.9, 7.6 + i * 0.72], [z + 1, 6.9 + i * 0.7]], 24).translate(side * 8.4, 0, 0)), { color: TONE.graphite })
    hulk.add('works', evenly(20, 340, 6).map((degrees) => {
      const [x, y] = [Math.cos(MathUtils.degToRad(degrees)), Math.sin(MathUtils.degToRad(degrees))]
      return pipe([at(side * 8.4 + x * 5, y * 5, 13), at(side * 8.4 + x * 7.6, y * 7.6, 16), at(side * 8.4 + x * 8, y * 8, 21)], 0.42, 5)
    }), { color: TONE.copper })
  }
  hulk.add('metal', [-1, 1].flatMap((up) => [beam(at(-13, up * 9, 12), at(13, up * 9, 12), 1.6, 1.6), beam(at(-13, up * 9, 12), at(-6, up * 13, -20), 1, 1), beam(at(13, up * 9, 12), at(6, up * 13, -20), 1, 1)]), { color: TONE.steel })
  return hulk
}

/** A piece of a wheel in which people used to live. */
export function buildRim(): HullBox {
  const hulk = createBuilding()
  const luck = { randomState: 3301 }
  const radius = 46
  const [from, to] = [-52, 48]
  const out = (degrees: number, reach: number, z = 0) => at(Math.sin(MathUtils.degToRad(degrees)) * reach, Math.cos(MathUtils.degToRad(degrees)) * reach - radius * 0.86, z)
  const cells = evenly(from, to, 9)
  cells.slice(0, -1).forEach((start, i) => {
    const middle = (start + cells[i + 1]) / 2
    const turn = -MathUtils.degToRad(middle)
    const torn = i === 0 || i === cells.length - 2
    const place = out(middle, radius)
    const put = (width: number, height: number, length: number, lift: number, z = 0) => block(width, height, length, 0.4).translate(0, lift, z).rotateZ(turn).translate(place.x, place.y, place.z)
    if (!torn) hulk.add('decks', put(8.6, 7.4, 15, 0), { swatch: i % 3 === 1 ? SWATCH.second : SWATCH.main })
    else hulk.add('works', put(5.6, 5.4, 11, 0), { color: TONE.graphite })
    if (random(luck) < 0.75 && !torn) hulk.add('paint', put(7, 1.1, 12.4, 4), { swatch: SWATCH.main })
    hulk.add('metal', [-1, 1].map((side) => put(9.4, 0.8, 0.9, -3.9, side * 6.8)), { color: TONE.gunmetal })
  })
  cells.forEach((degrees, i) => {
    const place = out(degrees, radius)
    const frame = [block(1.3, 11, 1.4, 0.2).translate(0, 0, 8.2), block(1.3, 11, 1.4, 0.2).translate(0, 0, -8.2), block(1.3, 1.4, 17.6, 0.2).translate(0, 5.2, 0), block(1.3, 1.4, 17.6, 0.2).translate(0, -5.2, 0)]
    if (i % 9 !== 0 || random(luck) < 0.6) hulk.add('metal', frame.map((part) => part.rotateZ(-MathUtils.degToRad(degrees)).translate(place.x, place.y, place.z)), { color: TONE.gunmetal })
  })
  // The spoke that held it.
  const hub = new Vector3(3, -radius * 0.42, 0)
  hulk.add('metal', [-1, 1].flatMap((side) => [beam(out(-3, radius - 5, side * 3), hub.clone().add(at(0, 0, side * 3)), 1.3, 1.3), beam(out(5, radius - 5, side * 3), hub.clone().add(at(1, 4, side * -2)), 0.7, 0.7)]), { color: TONE.steel })
  hulk.add('works', pipe([out(1, radius - 4), at(2, -radius * 0.2, 0.6), at(5, -radius * 0.45, 2.4), at(3, -radius * 0.6, 5)], 0.8, 7), { color: TONE.copper })
  for (const end of [from, to]) {
    for (let i = 0; i < 4; i++) {
      const root = out(end, radius + randomBetween(luck, -4, 4), randomBetween(luck, -6, 6))
      const tip = out(end + Math.sign(end) * randomBetween(luck, 6, 15), radius + randomBetween(luck, -6, 6), root.z + randomBetween(luck, -4, 4))
      hulk.add('metal', i % 2 ? beam(root, tip, 0.7, 1) : pipe([root, root.clone().lerp(tip, 0.5).add(at(0, 2, 1)), tip], 0.4, 5), { color: i % 2 ? TONE.steel : TONE.hose })
    }
  }
  return hulk
}
