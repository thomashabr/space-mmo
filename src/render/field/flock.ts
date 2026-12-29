import { type BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Vector3 } from 'three'
import type { StoneKind } from '../../sim/types.ts'
import type { RockMaterial } from './rock-material.ts'
import { shapeStones } from './rock-shapes.ts'
import type { RockLook } from './rubble.ts'

const FLOATS = 4

/** All rocks of one shape in one level of detail. */
class Swarm {
  readonly mesh: Mesh
  private readonly geometry = new InstancedBufferGeometry()
  private spheres!: InstancedBufferAttribute
  private spins!: InstancedBufferAttribute
  private looks!: InstancedBufferAttribute
  private capacity = 0
  private count = 0

  constructor(shape: BufferGeometry, material: RockMaterial) {
    this.geometry.index = shape.index
    this.geometry.setAttribute('position', shape.getAttribute('position'))
    this.geometry.setAttribute('normal', shape.getAttribute('normal'))
    this.geometry.setAttribute('aDeep', shape.getAttribute('aDeep'))
    this.grow(32)
    this.mesh = new Mesh(this.geometry, material)
    this.mesh.frustumCulled = false
  }

  private grow(capacity: number): void {
    const enlarge = (name: string, old?: InstancedBufferAttribute) => {
      const data = new Float32Array(capacity * FLOATS)
      if (old) data.set(old.array)
      const attribute = new InstancedBufferAttribute(data, FLOATS).setUsage(DynamicDrawUsage)
      this.geometry.setAttribute(name, attribute)
      return attribute as InstancedBufferAttribute
    }
    this.spheres = enlarge('aSphere', this.spheres)
    this.spins = enlarge('aSpin', this.spins)
    this.looks = enlarge('aLook', this.looks)
    this.capacity = capacity
  }

  begin(): void {
    this.count = 0
  }

  add(offset: Vector3, radius: number, { axis, speed, phase, tint }: RockLook, ore: number): void {
    if (this.count === this.capacity) this.grow(this.capacity * 2)
    const i = this.count++
    this.spheres.setXYZW(i, offset.x, offset.y, offset.z, radius)
    this.spins.setXYZW(i, axis.x, axis.y, axis.z, speed)
    this.looks.setXYZW(i, phase, ore, tint, 0)
  }

  end(): void {
    this.mesh.visible = this.count > 0
    this.geometry.instanceCount = this.count
    for (const attribute of [this.spheres, this.spins, this.looks]) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, this.count * FLOATS)
      attribute.needsUpdate = this.count > 0
    }
  }
}

/**
 * All rocks of one kind, in every shape and level of detail. Carving them takes long
 * enough to stop the picture, so it can be done a little at a time.
 */
export class Flock {
  readonly group = new Group()
  private readonly shaping: Generator<void, BufferGeometry[][]>
  private readonly material: RockMaterial
  private swarms: Swarm[][] = []
  private done = false

  constructor(kind: StoneKind, details: readonly number[], material: RockMaterial) {
    this.shaping = shapeStones(kind, details)
    this.material = material
  }

  /** Number of different shapes. */
  get count(): number {
    return this.swarms.length
  }

  work(): void {
    if (this.done) return
    const { done, value } = this.shaping.next()
    if (!done || !value) return
    this.swarms = value.map((versions) => versions.map((shape) => new Swarm(shape, this.material)))
    this.group.add(...this.swarms.flat().map(({ mesh }) => mesh))
    this.done = true
  }

  finish(): void {
    while (!this.done) this.work()
  }

  begin(): void {
    for (const swarm of this.swarms.flat()) swarm.begin()
  }

  add(level: number, offset: Vector3, radius: number, look: RockLook, ore: number): void {
    this.swarms[look.shape][level].add(offset, radius, look, ore)
  }

  end(): void {
    for (const swarm of this.swarms.flat()) swarm.end()
  }
}
