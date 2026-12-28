import { type Color, MathUtils, Vector3 } from 'three'
import type { Blasts } from './blasts.ts'
import type { SpriteBatch } from './sprites.ts'

const SPARKS_PER_SECOND = 34

const course = new Vector3()
const middle = new Vector3()

/** A thread of light that melts pieces out of a rock. */
export class MiningBeam {
  private time = 0
  private rest = 0

  /** `drilled` says how close the next piece is, 0 to 1. */
  draw(from: Vector3, to: Vector3, color: Color, drilled: number, dt: number, sprites: SpriteBatch, blasts: Blasts): void {
    this.time += dt
    course.subVectors(to, from)
    const length = course.length()
    course.divideScalar(length)
    middle.copy(from).addScaledVector(course, length / 2)
    const shiver = 0.82 + Math.sin(this.time * 71) * 0.1 + Math.sin(this.time * 113) * 0.08
    sprites.streak(middle, course, length, 0.42 + drilled * 0.2, color, 3 * shiver)
    sprites.streak(middle, course, length, 2.6, color, 0.34 * shiver)
    sprites.glow(from, 1.3, color, 0.9 * shiver)
    sprites.glow(to, MathUtils.lerp(7, 13, drilled) * shiver, color, 1.3)
    sprites.glow(to, 3.2, color, 2.4)
    this.rest += dt * SPARKS_PER_SECOND
    for (; this.rest >= 1; this.rest--) blasts.spatter(to, course, color)
  }
}
