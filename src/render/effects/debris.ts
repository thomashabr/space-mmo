import { type Color, Group, MathUtils, Vector3 } from 'three'
import { LIGHT } from '../palette.ts'
import { createSectionBody, type GiantView } from '../structures/giant-view.ts'
import type { Blasts } from './blasts.ts'

interface Chunk {
  body: Group
  velocity: Vector3
  axis: Vector3
  spin: number
  age: number
  seconds: number
  radius: number
  coat: readonly Color[]
}

const middle = new Vector3()

/** A giant that broke into pieces. They drift apart and one after another blow up for good. */
export class Debris {
  readonly group = new Group()
  private chunks: Chunk[] = []

  /** `coat` are the colors of its armor. */
  breakApart({ root, shape }: GiantView, velocity: Vector3, coat: readonly Color[]): void {
    for (const section of shape.sections) {
      const body = new Group()
      const shell = createSectionBody(section)
      shell.position.copy(section.middle).negate()
      body.add(shell)
      body.quaternion.copy(root.quaternion)
      middle.copy(section.middle).applyQuaternion(root.quaternion)
      body.position.copy(root.position).add(middle)
      this.group.add(body)
      this.chunks.push({
        body,
        velocity: middle.clone().normalize().multiplyScalar(MathUtils.randFloat(14, 30)).add(velocity),
        axis: new Vector3().randomDirection(),
        spin: MathUtils.randFloat(0.06, 0.2),
        age: 0,
        seconds: MathUtils.randFloat(5, 15),
        radius: section.radius,
        coat,
      })
    }
  }

  update(dt: number, blasts: Blasts): void {
    this.chunks = this.chunks.filter((chunk) => {
      const { body, velocity, axis, spin, radius, coat } = chunk
      chunk.age += dt
      body.position.addScaledVector(velocity, dt)
      body.rotateOnWorldAxis(axis, spin * dt)
      if (chunk.age < chunk.seconds) {
        // Fires inside keep breaking through until the last one.
        if (Math.random() < dt * 1.4) blasts.crack(middle.randomDirection().multiplyScalar(radius * 0.45).add(body.position), velocity, radius * 0.07)
        return true
      }
      blasts.shipBlast(body.position, velocity, radius * 0.24, LIGHT.foe, coat, 1.8)
      body.removeFromParent()
      return false
    })
  }

  clear(): void {
    this.group.clear()
    this.chunks = []
  }
}
