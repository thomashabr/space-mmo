import { Color, MathUtils, Vector3 } from 'three'
import { CAGE } from '../../sim/config.ts'
import type { Vec3 } from '../../sim/math.ts'
import { cageAt, cageBeams } from '../../sim/raid-attacks.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import { LIGHT } from '../palette.ts'
import { copyVec, toVector } from '../pose.ts'

const WHITE_HOT = new Color('#ffe2b8')
const CLOSED = CAGE.aimSeconds + CAGE.closeSeconds

const course = new Vector3()
const start = new Vector3()
const middle = new Vector3()
const spoke = new Vector3()

/** Six beams around the target. Thin lines show where they will burn, then they close in like a hand. */
export function drawCage(heart: Vector3, { course: axis, age }: { course: Vec3; age: number }, sprites: SpriteBatch): void {
  const { radius, heat } = cageAt(age)
  copyVec(course, axis)
  const warning = MathUtils.smoothstep(age, 0, 0.4) * (0.5 + 0.3 * Math.sin(age * 19))
  for (const offset of cageBeams(axis, age)) {
    start.copy(heart).add(toVector(offset))
    middle.copy(start).addScaledVector(course, CAGE.reach / 2)
    sprites.streak(middle, course, CAGE.reach, 7, LIGHT.foe, warning * (1 - heat))
    sprites.streak(middle, course, CAGE.reach, CAGE.beamRadius * 5, LIGHT.foe, heat * 1.5)
    sprites.streak(middle, course, CAGE.reach, CAGE.beamRadius * 1.4, WHITE_HOT, heat * 2.4)
    // His chest feeds them.
    copyVec(spoke, offset).divideScalar(radius)
    middle.copy(heart).addScaledVector(spoke, radius / 2)
    sprites.streak(middle, spoke, radius, 5 + heat * 9, LIGHT.foe, warning * 0.7 + heat)
    sprites.glow(start, 20 + heat * 34, LIGHT.foe, 0.5 + heat * 1.3)
  }
  if (age < CLOSED) return
  // The hand has closed, and everything inside of it burns for a moment.
  const flash = 1 - MathUtils.clamp((age - CLOSED) / CAGE.fadeSeconds, 0, 1)
  middle.copy(heart).addScaledVector(course, CAGE.reach / 2)
  sprites.streak(middle, course, CAGE.reach, CAGE.coreRadius * 3.4 * (0.4 + flash * 0.6), LIGHT.foe, flash ** 1.4 * 2.4)
  sprites.streak(middle, course, CAGE.reach, CAGE.coreRadius * 1.5 * flash, WHITE_HOT, flash ** 1.4 * 3)
}
