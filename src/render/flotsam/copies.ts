import { type BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type Material, type Matrix4 } from 'three'

/** What one of many copies has for itself. */
export interface Wearer {
  color: Color
  beat: number
  tint: number
}

export interface CopyPart {
  geometry: BufferGeometry
  material: Material
  isLamp: boolean
  order: number
}

const light = new Color()

/** The same shape many times over. All of its parts share one list of places. */
export class Copies {
  readonly meshes: InstancedMesh[]
  private readonly parts: readonly CopyPart[]
  private matrices!: InstancedBufferAttribute
  private colors!: InstancedBufferAttribute
  private lamps!: InstancedBufferAttribute
  /** Beat and tint, for surfaces that move by themselves. */
  private lives!: InstancedBufferAttribute
  private capacity = 0
  private count = 0

  constructor(parts: readonly CopyPart[], capacity: number) {
    this.parts = parts
    this.meshes = parts.map(({ geometry, material, order }) => {
      const mesh = new InstancedMesh(geometry, material, 0)
      // Copies are spread all over the place, and whoever adds them knows which ones are in sight.
      mesh.frustumCulled = false
      mesh.renderOrder = order
      return mesh
    })
    this.grow(capacity)
  }

  private grow(capacity: number): void {
    const enlarged = (width: number, old?: InstancedBufferAttribute): InstancedBufferAttribute => {
      const data = new Float32Array(capacity * width)
      if (old) data.set(old.array)
      return new InstancedBufferAttribute(data, width).setUsage(DynamicDrawUsage) as InstancedBufferAttribute
    }
    this.matrices = enlarged(16, this.matrices)
    this.colors = enlarged(3, this.colors)
    this.lamps = enlarged(3, this.lamps)
    this.lives = enlarged(2, this.lives)
    this.capacity = capacity
    for (const [i, mesh] of this.meshes.entries()) {
      mesh.instanceMatrix = this.matrices
      mesh.instanceColor = this.parts[i].isLamp ? this.lamps : this.colors
      mesh.geometry.setAttribute('aLife', this.lives)
    }
  }

  begin(): void {
    this.count = 0
  }

  /** `lamp` is how brightly its lamps shine right now. */
  add(matrix: Matrix4, { color, beat, tint }: Wearer, lamp: number): void {
    if (this.count === this.capacity) this.grow(this.capacity * 2)
    const i = this.count++
    matrix.toArray(this.matrices.array, i * 16)
    color.toArray(this.colors.array, i * 3)
    light.setScalar(lamp).toArray(this.lamps.array, i * 3)
    this.lives.setXY(i, beat, tint)
  }

  end(): void {
    for (const mesh of this.meshes) {
      mesh.visible = this.count > 0
      mesh.count = this.count
    }
    if (this.count === 0) return
    for (const list of [this.matrices, this.colors, this.lamps, this.lives]) {
      list.clearUpdateRanges()
      list.addUpdateRange(0, this.count * list.itemSize)
      list.needsUpdate = true
    }
  }
}
