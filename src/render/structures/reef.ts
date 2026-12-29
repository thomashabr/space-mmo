import { IcosahedronGeometry, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import type { Vec3 } from '../../sim/math.ts'
import { boneAt, LOWER_JAW, ribAt, ribs, SKULL, spineAt } from '../../sim/landmarks/whale.ts'
import type { CastFinish } from '../flotsam/cast.ts'
import { at, type HullBox } from '../ships/hulls/fittings.ts'
import { createDice, type Dice } from '../ships/kit/dice.ts'
import { turned } from '../ships/kit/parts.ts'
import type { Chore } from './building.ts'
import { type Girth, rounded, sweep } from './sweep.ts'

// Nothing is ever wasted down here. Whoever could not find a stone to live on has moved
// into the whale, and most of them have brought a lamp.

export const REEF_LOOK: CastFinish = {
  colors: ['#ffffff', '#a8506e', '#6f4a92', '#d8c7a4'],
  patina: '#000000',
  age: 0,
  metalness: 0,
  roughness: 0.74,
  shine: 1.4,
  dents: 0.5,
}
const ROSE = { swatch: 1 }
const VIOLET = { swatch: 2 }
const PALE = { swatch: 3 }

const LAMPS = ['#5fe9d6', '#ff93d4', '#b59cff', '#7fd4ff'] as const

/** A place to settle on, and the way that leads off the bone. */
interface Spot {
  foot: Vector3
  up: Vector3
}

/** Every rib has neighbours of its own. */
const settleOnRib = (index: number): Chore => (reef) => {
  const dice = createDice(2024 + index * 7)
  for (const spot of spotsOnRib(index, dice)) {
    const roll = dice()
    if (roll < 0.38) addWorms(reef, spot, 15 + dice() * 15, dice)
    else if (roll < 0.66) addFan(reef, spot, 34 + dice() * 40, dice)
    else if (roll < 0.82) addCups(reef, spot, 11 + dice() * 9, dice)
    else addAnemone(reef, spot, 15 + dice() * 10, dice)
  }
}

const settleOnHead: Chore = (reef) => {
  const dice = createDice(1999)
  for (const spot of spotsOnHead()) {
    addFan(reef, spot, 70 + dice() * 50, dice)
    addWorms(reef, spot, 26 + dice() * 14, dice)
    addCups(reef, spot, 15 + dice() * 8, dice)
  }
}

const settleOnSpine: Chore = (reef) => {
  const dice = createDice(1851)
  for (const spot of spotsOnSpine(dice)) (dice() < 0.5 ? addWorms : addAnemone)(reef, spot, 16 + dice() * 10, dice)
}

export const REEF: readonly Chore[] = [...ribs.map((_, i) => settleOnRib(i)), settleOnHead, settleOnSpine, (reef) => addLamps(reef, createDice(305))]

const vector = ({ x, y, z }: Vec3): Vector3 => at(x, y, z)

/** Away from the middle of the chest, somewhere along a rib. */
function onRib(index: number, side: number, t: number): Spot {
  const rib = ribs[index]
  const foot = vector(ribAt(rib, t, side))
  const middle = vector(spineAt(rib.share)).add(at(0, -rib.height * 0.42, rib.lean * t))
  const up = foot.clone().sub(middle).setZ(0).normalize()
  return { foot: foot.addScaledVector(up, rib.thickness * 0.4), up }
}

const spotsOnRib = (index: number, dice: Dice): Spot[] =>
  [1, -1].flatMap((side) => Array.from({ length: dice() < 0.6 ? 2 : 1 }, () => onRib(index, side, 0.12 + dice() * 0.8)))

function spotsOnHead(): Spot[] {
  const { x, y, z } = SKULL.middle
  const [, , bend] = LOWER_JAW
  return [
    { foot: at(x + 34, y + 72, z - 10), up: at(0.3, 1, 0.1).normalize() },
    { foot: at(x - 58, y + 50, z + 30), up: at(-0.6, 0.8, 0.4).normalize() },
    { foot: at(x + 150, y - 2, z - 62), up: at(0.7, 0.8, 0).normalize() },
    { foot: at(bend.x, bend.y + 14, bend.z), up: at(0.3, 1, 0).normalize() },
    { foot: at(-bend.x - 14, bend.y + 8, bend.z + 130), up: at(-0.9, 0.5, 0).normalize() },
  ]
}

const spotsOnSpine = (dice: Dice): Spot[] =>
  Array.from({ length: 11 }, (_, i) => {
    const share = 0.06 + (i / 11) * 0.72 + dice() * 0.03
    const side = dice() < 0.5 ? -1 : 1
    const up = at(side, 0.5, 0).normalize()
    return { foot: vector(spineAt(share)).addScaledVector(up, boneAt(share) * 0.86), up }
  })

/** Turns things that were built standing on the ground, and puts them on a bone. */
const planted = ({ foot, up }: Spot): Matrix4 => new Matrix4().compose(foot, new Quaternion().setFromUnitVectors(at(0, 1, 0), up), at(1, 1, 1))

const lampOf = (dice: Dice): string => LAMPS[Math.floor(dice() * LAMPS.length)]

/** Tubes that stand close together, each with a feather of light on top. */
function addWorms(reef: HullBox, spot: Spot, height: number, dice: Dice): void {
  const place = planted(spot)
  const color = lampOf(dice)
  const count = 7 + Math.floor(dice() * 7)
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4
    const out = Math.sqrt(i / count) * height * 0.62
    const foot = at(Math.cos(angle) * out, -2, Math.sin(angle) * out)
    const tall = height * (1.15 - (out / height) * 0.7) * (0.7 + dice() * 0.5)
    const tip = foot.clone().multiplyScalar(1.45).setY(tall)
    const thick = height * 0.055
    reef.add('paint', sweep({ way: (t) => foot.clone().lerp(tip, t).add(at(Math.cos(angle) * t * t * 2, 0, Math.sin(angle) * t * t * 2)), girth: (t) => [thick * (0.8 + t * 0.5) * rounded(t, 0.08), thick * (0.8 + t * 0.5) * rounded(t, 0.08)], rows: 5, sides: 5, up: at(0, 0, 1) }).applyMatrix4(place), PALE)
    reef.add('glow', new IcosahedronGeometry(thick * 1.5, 0).scale(1, 2, 1).translate(tip.x, tip.y + thick * 2, tip.z).applyMatrix4(place), { color })
  }
}

/** A flat bush that lets the current run through it. */
function addFan(reef: HullBox, spot: Spot, size: number, dice: Dice): void {
  const place = planted(spot).multiply(new Matrix4().makeRotationY(dice() * Math.PI))
  const fitting = dice() < 0.5 ? ROSE : VIOLET
  const grow = (from: Vector3, angle: number, length: number, thick: number, left: number): void => {
    const to = from.clone().add(at(Math.sin(angle) * length, Math.cos(angle) * length, (dice() - 0.5) * length * 0.16))
    reef.add('paint', sweep({ way: (t) => from.clone().lerp(to, t), girth: () => [thick, thick], rows: 3, sides: 3, up: at(0, 0, 1) }).applyMatrix4(place), fitting)
    if (left === 0) return
    const spread = 0.34 + dice() * 0.16
    for (const way of left % 2 ? [-1, 1] : [-1, 0, 1]) grow(from.clone().lerp(to, 0.86), angle * 0.94 + way * spread, length * (0.72 + dice() * 0.16), thick * 0.72, left - 1)
  }
  grow(at(0, -2, 0), (dice() - 0.5) * 0.2, size * 0.27, size * 0.02, 4)
}

/** Sponges like a set of vases. */
function addCups(reef: HullBox, spot: Spot, size: number, dice: Dice): void {
  const place = planted(spot)
  const fitting = [ROSE, VIOLET, PALE][Math.floor(dice() * 3)]
  const count = 3 + Math.floor(dice() * 3)
  for (let i = 0; i < count; i++) {
    const [angle, r] = [i * 2.4 + dice(), size * (0.34 + dice() * 0.3)]
    const tall = size * (1.1 + dice() * 1.4)
    const cup = turned([[-2, r * 0.5], [tall * 0.3, r * 0.82], [tall * 0.8, r], [tall, r * 0.94], [tall, r * 0.72], [tall * 0.5, r * 0.5]], 11)
      .rotateX(-Math.PI / 2)
      .rotateZ((dice() - 0.5) * 0.5)
      .translate(Math.cos(angle) * size * 0.72, 0, Math.sin(angle) * size * 0.72)
    reef.add('paint', cup.applyMatrix4(place), fitting)
  }
}

/** A foot with a crown of arms, and a light at the end of every one of them. */
function addAnemone(reef: HullBox, spot: Spot, size: number, dice: Dice): void {
  const place = planted(spot)
  const color = lampOf(dice)
  reef.add('paint', turned([[-2, size * 0.5], [size * 0.2, size * 0.4], [size * 0.62, size * 0.46], [size * 0.8, size * 0.62], [size * 0.86, size * 0.5], [size * 0.8, size * 0.1]], 14).rotateX(-Math.PI / 2).applyMatrix4(place), VIOLET)
  const arms = 17
  for (let i = 0; i < arms; i++) {
    const angle = i * 2.4
    const share = (i + 1) / arms
    const out = at(Math.cos(angle), 0, Math.sin(angle))
    const [reach, tall] = [size * (0.4 + share * 1.05), size * (1.7 - share * 0.9)]
    const curl = 0.8 + dice() * 0.5
    const way = (t: number): Vector3 => out.clone().multiplyScalar(size * 0.36 * share + reach * t).setY(size * 0.76 + tall * Math.sin(t * Math.PI * 0.62) * curl)
    const slim = (t: number): Girth => {
      const thick = MathUtils.lerp(size * 0.085, size * 0.04, t)
      return [thick, thick]
    }
    reef.add('paint', sweep({ way, girth: slim, rows: 7, sides: 5, up: at(0, 0, 1) }).applyMatrix4(place), ROSE)
    const tip = way(1)
    reef.add('glow', new IcosahedronGeometry(size * 0.075, 0).translate(tip.x, tip.y, tip.z).applyMatrix4(place), { color })
  }
}

/** Small lights in rows along the ribs, as if somebody had wanted to find the way back out. */
function addLamps(reef: HullBox, dice: Dice): void {
  for (let i = 0; i < ribs.length; i++) {
    for (const side of [1, -1]) {
      const color = lampOf(dice)
      const [from, length] = [0.2 + dice() * 0.4, 0.12 + dice() * 0.3]
      const count = Math.round(length * 34)
      for (let k = 0; k < count; k++) {
        const { foot, up } = onRib(i, side, Math.min(0.96, from + (k / count) * length))
        foot.addScaledVector(up, -ribs[i].thickness * 0.95).z += (dice() - 0.5) * 9
        reef.add('glow', new IcosahedronGeometry(0.7 + dice() ** 2 * 1.5, 0).translate(foot.x, foot.y, foot.z), { color })
      }
    }
  }
}
