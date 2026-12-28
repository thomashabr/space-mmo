import { Matrix4, Quaternion, Vector3 } from 'three'
import { random, randomBetween, randomDirection } from '../../sim/random.ts'
import { clad, evenly, limb, type Pot } from '../ships/kit/cladding.ts'
import { coreOf } from '../ships/kit/loft.ts'
import { beam, block, pipe, turned } from '../ships/kit/parts.ts'
import { SWATCH } from '../ships/kit/plating.ts'
import { curve, type Skin } from '../ships/kit/skin.ts'
import { TONE } from '../ships/kit/tones.ts'
import { addNozzle } from './parts.ts'
import { createSection, HEAVY, type Section } from './structure.ts'

// The freighter Albatros. It broke in two and its lights went out long ago, so
// nothing here glows. See the wreck in src/sim/solids.ts for its solid parts.

const FADED: Pot = { swatch: SWATCH.main }
const PATCHED: Pot = { swatch: SWATCH.second }
const BLUE: Pot = { swatch: SWATCH.accent }
const SCORCHED: Pot = { swatch: SWATCH.dark }
const CRATES = [FADED, BLUE, PATCHED, SCORCHED]

/** The same scrap floats around on every visit. */
const dice = () => ({ randomState: 4217 })

export function buildWreck(): Section[] {
  const wreck = createSection()
  const bow = limb(new Vector3(-20, 0, -286), new Vector3(-8, 6, -30), halfOf([[0, 3, 4], [14, 14, 13], [52, 27, 24], [120, 35, 32], [232, 38, 36], [256, 38, 36]]))
  const stern = limb(new Vector3(18, -31, 34), new Vector3(78, -53, 252), halfOf([[0, 38, 36], [30, 38, 36], [120, 37, 34], [186, 33, 30], [214, 24, 22], [226, 20, 19]]))
  addHalf(wreck, bow, 2, 224, 256)
  addHalf(wreck, stern, 224, 34, 0)
  addTear(wreck, bow, 224, 256)
  addTear(wreck, stern, 34, 0)
  for (const side of [-1, 1]) addNozzle(wreck, new Vector3(77 + side * 10, -53, 251), 8.5)
  addScrap(wreck)
  return [wreck]
}

const halfOf = (rows: readonly (readonly number[])[]) => {
  const at = curve(rows)
  return (z: number) => {
    const [width, height] = at(z)
    return { x: 0, y: 0, width, top: height, bottom: height * 0.86, edge: 0.66 }
  }
}

/** Armor from the closed `end` to the last whole frame. The closer to the tear, the more of it is gone. */
function addHalf(wreck: Section, skin: Skin, end: number, frame: number, tear: number): void {
  const world = dice()
  const [low, high] = [Math.min(end, frame), Math.max(end, frame)]
  wreck.add('metal', coreOf(skin, low + 1, high, 2.2, 18, 30), { color: TONE.graphite })
  const rows = evenly(low + 2, high, 9)
  clad(wreck, skin, {
    rows,
    columns: evenly(-180, 180, 9),
    style: { ...HEAVY, worn: 2.6, step: 11 },
    tone: (row, column) => {
      const near = 1 - Math.abs((rows[row] + rows[row + 1]) / 2 - tear) / (high - low)
      if (random(world) < 0.08 + near ** 3 * 0.6) return null
      if (near > 0.72 && random(world) < 0.7) return SCORCHED
      return row === 2 && column > 3 ? BLUE : random(world) < 0.14 ? PATCHED : FADED
    },
  })
}

/** Bare frames and torn pipes reach out of the broken end. */
function addTear(wreck: Section, skin: Skin, frame: number, tear: number): void {
  const world = dice()
  const inner = skin.raised(() => -2.4)
  const out = Math.sign(tear - frame)
  for (const share of [0.02, 0.34, 0.68, 0.98]) {
    const z = frame + (tear - frame) * share
    const missing = randomBetween(world, 20, 40 + share * 150)
    const start = randomBetween(world, 0, 360)
    const arc = evenly(start, start + 360 - missing, 16).map((degrees) => inner.at(z, degrees))
    wreck.add('metal', pipe(arc, 1.5, 6), { color: TONE.gunmetal })
  }
  for (const degrees of evenly(0, 330, 11)) {
    const reach = frame + (tear - frame) * randomBetween(world, 0.3, 1.25)
    wreck.add('metal', beam(inner.at(frame - out * 4, degrees), inner.at(reach, degrees + randomBetween(world, -7, 7)), 1.5, 2.4), { color: TONE.gunmetal })
  }
  for (let i = 0; i < 9; i++) {
    const degrees = randomBetween(world, 0, 360)
    const root = inner.at(frame, degrees).lerp(inner.at(frame, degrees + 180), randomBetween(world, 0.15, 0.5))
    const swing = new Vector3(randomBetween(world, -12, 12), randomBetween(world, -12, 12), out * randomBetween(world, 18, 44))
    const middle = root.clone().addScaledVector(swing, 0.5).add(new Vector3(0, randomBetween(world, -7, 7), 0))
    wreck.add('metal', pipe([root, middle, root.clone().add(swing)], randomBetween(world, 0.5, 1.5), 6), { color: i % 3 ? TONE.hose : TONE.copper })
  }
  // A deck torn in half
  const deck = inner.at(frame - out * 6, 0).lerp(inner.at(frame - out * 6, 180), 0.5)
  wreck.add('metal', block(58, 1.6, 34, 0.3).translate(deck.x, deck.y - 6, deck.z), { color: TONE.soot })
  wreck.add('metal', turned([[-9, 4], [-8, 8], [8, 8], [9, 4]], 16).translate(deck.x + 9, deck.y + 6, deck.z), { color: TONE.titanium })
}

/** Containers and plates that spilled out of the hold. */
function addScrap(wreck: Section): void {
  const world = dice()
  for (let i = 0; i < 34; i++) {
    const { x, y, z } = randomDirection(world)
    const away = randomBetween(world, 46, 210)
    const position = new Vector3(8 + x * away * 1.2, -14 + y * away * 0.7, 4 + z * away)
    const axis = randomDirection(world)
    const turn = new Quaternion().setFromAxisAngle(new Vector3(axis.x, axis.y, axis.z), randomBetween(world, 0, Math.PI * 2))
    const pose = new Matrix4().compose(position, turn, new Vector3(1, 1, 1))
    if (i % 3 === 0) {
      wreck.add('metal', block(randomBetween(world, 5, 12), 0.7, randomBetween(world, 6, 16), 0.2).applyMatrix4(pose), { color: TONE.gunmetal })
      continue
    }
    wreck.add('paint', block(6, 6.4, 15, 0.4).applyMatrix4(pose), CRATES[i % CRATES.length])
    for (const end of [-6.2, 0, 6.2]) wreck.add('metal', block(6.6, 7, 0.9, 0.16).translate(0, 0, end).applyMatrix4(pose), { color: TONE.steel })
  }
}
