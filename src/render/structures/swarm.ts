import { Color, Group, InstancedMesh, type Matrix4 } from 'three'
import type { SectionShape } from './structure.ts'

const tint = new Color()

/** Whatever is made of many pieces that move on their own. */
interface Crowd {
  readonly group: Group
  place(index: number, matrix: Matrix4): void
  light(index: number, strength: number): void
  commit(): void
}

/** Many copies of one shape. Each has its own place and its own light in the seams. */
export class Swarm implements Crowd {
  readonly group = new Group()
  readonly count: number
  private readonly layers: InstancedMesh[]
  private readonly veins: InstancedMesh

  /** Light has to be the last of the parts, as it is in every finished structure. */
  constructor({ parts }: SectionShape, count: number) {
    this.count = count
    this.layers = parts.map(({ geometry, material }) => new InstancedMesh(geometry, material, count))
    this.veins = this.layers[this.layers.length - 1]
    // Creates the color buffer now, so that its shader is ready with the rest of the scene.
    this.veins.setColorAt(0, tint)
    // Copies are spread all over the place, and their common box is never measured.
    for (const layer of this.layers) layer.frustumCulled = false
    this.group.add(...this.layers)
  }

  place(index: number, matrix: Matrix4): void {
    for (const layer of this.layers) layer.setMatrixAt(index, matrix)
  }

  light(index: number, strength: number): void {
    this.veins.setColorAt(index, tint.setScalar(strength))
  }

  /** Call once after all copies have their new places. */
  commit(): void {
    for (const layer of this.layers) layer.instanceMatrix.needsUpdate = true
    if (this.veins.instanceColor) this.veins.instanceColor.needsUpdate = true
  }
}

/** Copies of a few shapes that take turns, so that nobody notices how few there are. */
export class MixedSwarm implements Crowd {
  readonly group = new Group()
  private readonly swarms: Swarm[]

  constructor(shapes: readonly SectionShape[], count: number) {
    this.swarms = shapes.map((shape, i) => new Swarm(shape, Math.ceil((count - i) / shapes.length)))
    this.group.add(...this.swarms.map(({ group }) => group))
  }

  place(index: number, matrix: Matrix4): void {
    this.swarms[index % this.swarms.length].place(Math.floor(index / this.swarms.length), matrix)
  }

  light(index: number, strength: number): void {
    this.swarms[index % this.swarms.length].light(Math.floor(index / this.swarms.length), strength)
  }

  commit(): void {
    for (const swarm of this.swarms) swarm.commit()
  }
}
