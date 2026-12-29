import type { SeededDice } from '../cells.ts'
import { add, addScaled, cross, lookRotation, mix, multiplyQuat, normalize, type Quat, quatFromRotationVector, rotate, scale, UP, type Vec3, vec3 } from '../math.ts'
import { random, randomBetween, randomDirection } from '../random.ts'
import type { FlotsamKind, GroupKind } from '../types.ts'
import { girthOfWheel, pitchOf, TEETH } from './wheels.ts'

// Things that ended up in the same place, and why they lie there the way they do.

export interface Member {
  thing: FlotsamKind
  /** Meters from the middle of the group. */
  offset: Vec3
  /** The same for everything that may as well come in any size, or be turned in any way. */
  size?: number
  facing?: Quat
  spin?: Vec3
  /** Whoever shares it travels side by side. */
  beat?: number
}

/** Meters from the middle of a group to the middle of its last member at most. */
export const GROUP_REACH = 460

const times = <T>(count: number, create: (index: number) => T): T[] => Array.from({ length: count }, (_, i) => create(i))
const count = (dice: SeededDice, least: number, most: number): number => Math.floor(randomBetween(dice, least, most + 1))

/** Anywhere in a ball, or in one that has been pressed flat. */
function inside(dice: SeededDice, radius: number, flat = 1): Vec3 {
  const { x, y, z } = scale(randomDirection(dice), radius * Math.cbrt(random(dice)))
  return vec3(x, y * flat, z)
}

const strewn = (dice: SeededDice, thing: FlotsamKind, amount: number, radius: number, flat = 1): Member[] =>
  times(amount, () => ({ thing, offset: inside(dice, radius, flat) }))

/** A level direction. */
function course(dice: SeededDice): Vec3 {
  const angle = randomBetween(dice, 0, Math.PI * 2)
  return vec3(Math.cos(angle), 0, Math.sin(angle))
}

/** Places along a gentle arc, the middle of it in the middle of the group. */
function arc(dice: SeededDice, amount: number, length: number, bend: number, rise = 0): Vec3[] {
  const along = course(dice)
  const aside = cross(UP, along)
  return times(amount, (i) => {
    const share = amount === 1 ? 0 : i / (amount - 1) - 0.5
    return add(addScaled(scale(along, share * length), aside, (share * share * 4 - 0.5) * bend), scale(UP, share * rise))
  })
}

/** Wheels that still turn each other. */
function clockwork(dice: SeededDice): Member[] {
  const lying = lookRotation(randomDirection(dice))
  const [right, up, axis] = [vec3(1), vec3(0, 1), vec3(0, 0, 1)].map((side) => rotate(lying, side))
  const wheels: Member[] = []
  let teeth = 36
  let middle = vec3()
  let phase = 0
  let speed = randomBetween(dice, 0.1, 0.18)
  let way = randomBetween(dice, 0, Math.PI * 2)
  for (let i = count(dice, 5, 7); i > 0; i--) {
    wheels.push({ thing: 'gear', offset: middle, size: girthOfWheel(teeth), facing: multiplyQuat(lying, quatFromRotationVector(vec3(0, 0, phase))), spin: scale(axis, speed) })
    const next = TEETH[Math.floor(random(dice) * TEETH.length)]
    way += randomBetween(dice, -0.6, 0.6)
    middle = addScaled(addScaled(middle, right, Math.cos(way) * (pitchOf(teeth) + pitchOf(next))), up, Math.sin(way) * (pitchOf(teeth) + pitchOf(next)))
    // Where one wheel has a tooth the other one needs a gap.
    phase = way + Math.PI - Math.PI / next + (teeth / next) * (way - phase)
    speed *= -teeth / next
    teeth = next
  }
  const balance = scale(wheels.reduce((sum, { offset }) => add(sum, offset), vec3()), -1 / wheels.length)
  for (const wheel of wheels) wheel.offset = add(wheel.offset, balance)
  return wheels
}

/** Steps of a scale without any wrong notes. The larger a bell, the lower it sounds. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]
const chimeSize = (step: number): number => 20 / 2 ** (step / 12)

const leaning = (dice: SeededDice, up: Vec3): Quat => lookRotation(normalize(cross(up, randomDirection(dice))), up)

export const GROUPS: Record<GroupKind, (dice: SeededDice) => Member[]> = {
  /** A hold that broke open while the ship was still moving. */
  spill(dice) {
    const line = arc(dice, count(dice, 16, 22), 720, 130, 80)
    return [
      { thing: 'hulk', offset: line[0], size: randomBetween(dice, 44, 60) },
      ...line.slice(1).map((place, i): Member => ({ thing: i % 9 === 7 ? 'pod' : 'crate', offset: add(place, inside(dice, 16 + i * 3.4)) })),
    ]
  },

  graveyard: (dice) => [
    ...times(count(dice, 4, 6), (i): Member => ({ thing: 'hulk', offset: inside(dice, 400, 0.6), size: mix(74, 30, i / 5) })),
    ...strewn(dice, 'fuel', count(dice, 1, 3), 380, 0.6),
    ...strewn(dice, 'pod', 2, 340, 0.6),
    ...strewn(dice, 'crate', count(dice, 3, 6), 400, 0.6),
    ...strewn(dice, 'satellite', 1, 400, 0.6),
  ],

  /** Tanks too close to each other. */
  depot: (dice) => [...strewn(dice, 'fuel', count(dice, 6, 9), 130, 0.7), ...strewn(dice, 'crate', count(dice, 2, 4), 190, 0.7)],

  /** Launched one after the other, and still in line. */
  train(dice) {
    const line = arc(dice, count(dice, 7, 10), 860, 60, 60)
    const facing = leaning(dice, normalize(add(UP, scale(randomDirection(dice), 0.7))))
    return line.map((offset) => ({ thing: 'satellite', offset, size: 19, facing, spin: vec3() }))
  },

  shoal: (dice) => [
    { thing: 'jelly', offset: vec3(), size: randomBetween(dice, 46, 58) },
    ...times(count(dice, 10, 16), (): Member => ({ thing: 'jelly', offset: inside(dice, 270, 0.62), size: mix(9, 26, random(dice) ** 2) })),
  ],

  /** Behind each other's wings, like geese. */
  flight(dice) {
    const back = course(dice)
    const aside = cross(UP, back)
    const beat = random(dice)
    return times(count(dice, 3, 6), (i) => {
      const row = Math.ceil(i / 2)
      return { thing: 'manta', offset: addScaled(addScaled(scale(back, row * 70), aside, (i % 2 ? 1 : -1) * row * 72), UP, randomBetween(dice, -14, 14)), size: i === 0 ? 46 : randomBetween(dice, 26, 38), beat }
    })
  },

  /** All tails point the same way, however the heads tumble. */
  comets: (dice) => arc(dice, count(dice, 2, 3), 700, 200, 260).map((offset, i) => ({ thing: 'comet', offset, size: i === 0 ? 30 : randomBetween(dice, 16, 24) })),

  flurry: (dice) => strewn(dice, 'snowflake', count(dice, 10, 16), 260, 0.8),

  /** A garland somebody forgot to take down. */
  garland: (dice) => arc(dice, count(dice, 13, 18), 620, 240, 40).map((place, i, { length }) => ({ thing: 'lantern', offset: addScaled(place, UP, ((i / (length - 1) - 0.5) ** 2 - 0.125) * 190) })),

  clockwork,

  /** Every bird loses a few of them. */
  moult: (dice) => strewn(dice, 'feather', count(dice, 5, 8), 260, 0.8),

  /** Hung up by size. Whoever hits them one after the other hears a scale. */
  chime(dice) {
    const line = arc(dice, SCALE.length, 440, 90)
    return SCALE.map((step, i) => ({ thing: 'bell', offset: line[i], size: chimeSize(step) }))
  },

  fluff: (dice) => strewn(dice, 'dandelion', count(dice, 11, 17), 280, 0.7),

  /** Tea for four, a while ago. */
  teaset(dice) {
    const cups = times(4, (i): Member[] => {
      const angle = (i / 4) * Math.PI * 2 + randomBetween(dice, -0.5, 0.5)
      const place = vec3(Math.cos(angle) * randomBetween(dice, 90, 170), randomBetween(dice, -50, 50), Math.sin(angle) * randomBetween(dice, 90, 170))
      const up = normalize(add(UP, scale(randomDirection(dice), 0.8)))
      const size = randomBetween(dice, 14, 19)
      return [
        { thing: 'teacup', offset: place, size, facing: leaning(dice, up) },
        // The saucer has started to drift off.
        { thing: 'plate', offset: addScaled(place, up, -size * randomBetween(dice, 1.5, 2.4)), size: size * 1.35, facing: leaning(dice, normalize(add(up, scale(randomDirection(dice), 0.4)))) },
      ]
    })
    return [
      { thing: 'teapot', offset: vec3(), size: randomBetween(dice, 34, 40), facing: leaning(dice, normalize(add(UP, scale(randomDirection(dice), 0.6)))) },
      ...cups.flat(),
      ...strewn(dice, 'plate', count(dice, 2, 4), 260, 0.7),
      ...strewn(dice, 'spoon', 1, 200, 0.7),
    ]
  },
}
