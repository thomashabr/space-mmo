import { Group, MathUtils } from 'three'
import { createPartMesh } from './engine-view.ts'
import type { WingParts } from './ship-parts.ts'

const BEATS_PER_SECOND = 0.85

/** One wing of a living machine. */
export class WingView {
  readonly group = new Group()
  private readonly side: WingParts['side']
  private phase = 0
  private folded = 0

  constructor({ joint, side, parts }: WingParts) {
    this.side = side
    this.group.position.copy(joint)
    this.group.add(...parts.map((part) => createPartMesh(part, false)))
  }

  /** `rush` is the speed compared to the fastest ordinary flight. Whoever is faster has folded wings. */
  update(rush: number, dt: number): void {
    this.folded = MathUtils.damp(this.folded, rush > 1.2 ? 1 : 0, 7, dt)
    this.phase += dt * BEATS_PER_SECOND * Math.PI * 2 * (1 - this.folded * 0.8)
    const beat = Math.sin(this.phase) * 0.46 * (1 - this.folded)
    // A wing goes down faster and turns its front edge with it.
    this.group.rotation.set(Math.cos(this.phase) * 0.16 * (1 - this.folded), -this.side * this.folded * 0.72, this.side * (0.14 + beat))
  }
}
