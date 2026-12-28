import { BufferAttribute, BufferGeometry, type Vector3 } from 'three'

/** Length of the tile with small surface details, in meters. */
export const DETAIL_TILE = 2.4

/** Collects loose triangles with everything the ship materials need to know. */
export class Sheet {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly details: number[] = []
  private readonly finishes: number[] = []

  /** `detail` is a position on the detail tile in meters, `wear` says how much paint is gone. */
  corner(point: Vector3, normal: Vector3, detail: readonly [number, number], wear: number): void {
    this.positions.push(point.x, point.y, point.z)
    this.normals.push(normal.x, normal.y, normal.z)
    this.details.push(detail[0] / DETAIL_TILE, detail[1] / DETAIL_TILE)
    this.finishes.push(wear, 1)
  }

  cut(): BufferGeometry {
    return new BufferGeometry()
      .setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
      .setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
      .setAttribute('uv1', new BufferAttribute(new Float32Array(this.details), 2))
      .setAttribute('aFinish', new BufferAttribute(new Float32Array(this.finishes), 2))
  }
}
