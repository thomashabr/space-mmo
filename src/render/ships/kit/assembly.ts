import { BufferAttribute, type BufferGeometry, Color, type ColorRepresentation, Matrix4, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { around, unpacked } from './parts.ts'
import { DETAIL_TILE } from './sheet.ts'

export interface Fitting {
  color?: ColorRepresentation
  /** Number of the color of the coat. Bare parts take none. */
  swatch?: number
  /** Adds a copy on the other side of the ship. */
  mirrored?: boolean
  /** Repeats everything in a circle around the Z axis, this many times in total. */
  copies?: number
}

/** A box of finished parts, sorted by the material they will be made of. */
export class Assembly<Layer extends string> {
  private readonly layers = new Map<Layer, BufferGeometry[]>()

  add(layer: Layer, parts: BufferGeometry | BufferGeometry[], { color = '#ffffff', swatch = 0, mirrored = false, copies = 1 }: Fitting = {}): this {
    const box = this.layers.get(layer) ?? []
    this.layers.set(layer, box)
    for (const part of [parts].flat()) {
      const dressed = dress(part, new Color(color), swatch)
      const sides = mirrored ? [dressed, mirrorX(dressed)] : [dressed]
      box.push(...(copies > 1 ? sides.flatMap((side) => around(side, copies)) : sides))
    }
    return this
  }

  has(layer: Layer): boolean {
    return this.layers.has(layer)
  }

  /** The same box for the other side of the ship. */
  mirror(): Assembly<Layer> {
    const other = new Assembly<Layer>()
    for (const [layer, parts] of this.layers) other.layers.set(layer, parts.map(mirrorX))
    return other
  }

  move(x: number, y: number, z = 0): this {
    return this.transform(new Matrix4().makeTranslation(x, y, z))
  }

  scale(by: number): this {
    return this.transform(new Matrix4().makeScale(by, by, by))
  }

  transform(matrix: Matrix4): this {
    for (const part of [...this.layers.values()].flat()) part.applyMatrix4(matrix)
    return this
  }

  join(other: Assembly<Layer>): this {
    for (const [layer, parts] of other.layers) this.layers.set(layer, [...(this.layers.get(layer) ?? []), ...parts])
    return this
  }

  /** Which corners of the shape `take` returns belong to parts of at least this size, in meters. */
  large(layer: Layer, least: number): Uint32Array {
    const corners: number[] = []
    let first = 0
    for (const part of this.layers.get(layer) ?? []) {
      const { count } = part.getAttribute('position')
      if (sizeOf(part) >= least) for (let i = 0; i < count; i++) corners.push(first + i)
      first += count
    }
    return new Uint32Array(corners)
  }

  /** Where each part begins in the shape `take` returns, and where the last one ends. */
  starts(layer: Layer): number[] {
    const starts = [0]
    for (const part of this.layers.get(layer) ?? []) starts.push(starts[starts.length - 1] + part.getAttribute('position').count)
    return starts
  }

  /** Every part of one layer as a single shape. `finish` may adjust each part before they grow together. */
  take(layer: Layer, finish?: (part: BufferGeometry) => void): BufferGeometry {
    const parts = this.layers.get(layer)
    if (!parts) throw new Error(`Nothing was added to the layer ${layer}.`)
    if (finish) parts.forEach(finish)
    const merged = mergeGeometries(parts)
    if (!merged) throw new Error(`Parts of the layer ${layer} have different attributes and cannot be merged.`)
    return merged
  }
}

function sizeOf(part: BufferGeometry): number {
  // The part may have been moved since somebody last asked.
  part.computeBoundingBox()
  return part.boundingBox!.getSize(new Vector3()).length()
}

/** Fills in whatever the materials expect and the part does not have yet. */
function dress(part: BufferGeometry, color: Color, swatch: number): BufferGeometry {
  const geometry = unpacked(part)
  const { count } = geometry.getAttribute('position')
  // Leftovers of the ready-made shapes. Artwork gets its own mapping later.
  geometry.deleteAttribute('uv')
  if (!geometry.hasAttribute('uv1')) projectDetails(geometry)
  if (!geometry.hasAttribute('aFinish')) {
    const finish = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) finish[i * 2 + 1] = 1
    geometry.setAttribute('aFinish', new BufferAttribute(finish, 2))
  }
  if (!geometry.hasAttribute('aSwatch')) geometry.setAttribute('aSwatch', new BufferAttribute(new Float32Array(count).fill(swatch), 1))
  if (!geometry.hasAttribute('color')) {
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3)
    geometry.setAttribute('color', new BufferAttribute(colors, 3))
  }
  return geometry
}

/** Lays the detail tile over each triangle from the side it faces most. */
function projectDetails(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position')
  const details = new Float32Array(position.count * 2)
  const corners = [new Vector3(), new Vector3(), new Vector3()]
  const normal = new Vector3()
  const edge = new Vector3()
  for (let i = 0; i < position.count; i += 3) {
    corners.forEach((corner, k) => corner.fromBufferAttribute(position, i + k))
    normal.subVectors(corners[1], corners[0]).cross(edge.subVectors(corners[2], corners[0]))
    const [x, y, z] = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)]
    corners.forEach((corner, k) => {
      const spot = x > y && x > z ? [corner.z, corner.y] : y > z ? [corner.z, corner.x] : [corner.x, corner.y]
      details[(i + k) * 2] = spot[0] / DETAIL_TILE
      details[(i + k) * 2 + 1] = spot[1] / DETAIL_TILE
    })
  }
  geometry.setAttribute('uv1', new BufferAttribute(details, 2))
}

function mirrorX(geometry: BufferGeometry): BufferGeometry {
  const mirrored = geometry.clone().scale(-1, 1, 1)
  // Mirroring turns triangles inside out, swapping two corners turns them back.
  for (const attribute of Object.values(mirrored.attributes)) {
    const { itemSize } = attribute
    const values = attribute.array
    for (let i = itemSize; i < values.length; i += itemSize * 3) {
      for (let k = 0; k < itemSize; k++) {
        const swap = values[i + k]
        values[i + k] = values[i + k + itemSize]
        values[i + k + itemSize] = swap
      }
    }
  }
  return mirrored
}
