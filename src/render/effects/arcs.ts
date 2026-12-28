import { type Color, MathUtils, Vector3 } from 'three'
import type { SpriteBatch } from './sprites.ts'

const SECONDS = 0.16
/** Meters of one straight piece. */
const PIECE = 11
const LIMIT = 24

interface Arc {
  from: Vector3
  to: Vector3
  age: number
  color: Color
}

const corner = new Vector3()
const last = new Vector3()
const course = new Vector3()
const middle = new Vector3()
const aside = new Vector3()

/** Lightning jumping from a ball of energy to whoever is close. */
export class Arcs {
  private readonly arcs: Arc[] = []

  strike(from: Vector3, to: Vector3, color: Color): void {
    this.arcs.push({ from, to, age: 0, color })
    if (this.arcs.length > LIMIT) this.arcs.shift()
  }

  clear(): void {
    this.arcs.length = 0
  }

  update(dt: number, sprites: SpriteBatch): void {
    for (const arc of this.arcs) arc.age += dt
    while (this.arcs.length > 0 && this.arcs[0].age > SECONDS) this.arcs.shift()
    for (const arc of this.arcs) draw(arc, sprites)
  }
}

/** Finds a new way in every frame, so it trembles. */
function draw({ from, to, age, color }: Arc, sprites: SpriteBatch): void {
  const length = from.distanceTo(to)
  const pieces = Math.max(2, Math.ceil(length / PIECE))
  const strength = (1 - age / SECONDS) * 2.4
  last.copy(from)
  for (let i = 1; i <= pieces; i++) {
    corner.copy(from).lerp(to, i / pieces)
    // Both ends stay where they are.
    if (i < pieces) corner.addScaledVector(aside.randomDirection(), MathUtils.randFloat(0.1, 0.5) * PIECE)
    course.subVectors(corner, last)
    const reach = course.length() || 1
    sprites.streak(middle.addVectors(corner, last).divideScalar(2), course.divideScalar(reach), reach * 1.5, 1.5, color, strength)
    last.copy(corner)
  }
  sprites.glow(to, 7, color, strength * 0.7)
}
