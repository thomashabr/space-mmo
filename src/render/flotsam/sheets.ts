import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Shapes for surfaces with a will of their own. Every corner knows four numbers that tell
// the shader where it sits: usually the part, the way along it, the way around it and some luck.

export type Sheet = readonly [part: number, along: number, around: number, luck: number]

export interface Corner {
  place: Vector3
  sheet: Sheet
}

/** A net of corners. `at` is asked for each of them, from 0 to 1 both ways. */
export function net(rows: number, columns: number, at: (along: number, around: number) => Corner): BufferGeometry {
  const count = (rows + 1) * (columns + 1)
  const positions = new Float32Array(count * 3)
  const sheets = new Float32Array(count * 4)
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const i = row * (columns + 1) + column
      const { place, sheet } = at(row / rows, column / columns)
      place.toArray(positions, i * 3)
      sheets.set(sheet, i * 4)
    }
  }
  const faces: number[] = []
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const near = row * (columns + 1) + column
      const far = near + columns + 1
      faces.push(near, far, near + 1, near + 1, far, far + 1)
    }
  }
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)).setAttribute('aSheet', new BufferAttribute(sheets, 4)).setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

/** Closes the seam where the first and the last column of a net meet. */
export function sewn(geometry: BufferGeometry, rows: number, columns: number): BufferGeometry {
  const normal = geometry.getAttribute('normal')
  const [first, last] = [new Vector3(), new Vector3()]
  for (let row = 0; row <= rows; row++) {
    const [a, b] = [row * (columns + 1), row * (columns + 1) + columns]
    first.fromBufferAttribute(normal, a).add(last.fromBufferAttribute(normal, b)).normalize()
    normal.setXYZ(a, first.x, first.y, first.z)
    normal.setXYZ(b, first.x, first.y, first.z)
  }
  return geometry
}

/** Gives a ready-made shape the same numbers everywhere, or some that depend on the place. */
export function marked(source: BufferGeometry, sheetAt: (place: Vector3) => Sheet): BufferGeometry {
  const position = source.getAttribute('position')
  const sheets = new Float32Array(position.count * 4)
  const place = new Vector3()
  for (let i = 0; i < position.count; i++) sheets.set(sheetAt(place.fromBufferAttribute(position, i)), i * 4)
  return source.setAttribute('aSheet', new BufferAttribute(sheets, 4))
}

const KEPT = new Set(['position', 'normal', 'aSheet'])

/** Several shapes as one. */
export function stitch(shapes: readonly BufferGeometry[]): BufferGeometry {
  const plain = shapes.map((shape) => {
    const loose = shape.index ? shape.toNonIndexed() : shape
    for (const name of Object.keys(loose.attributes)) if (!KEPT.has(name)) loose.deleteAttribute(name)
    return loose
  })
  const whole = mergeGeometries(plain)
  if (!whole) throw new Error('These shapes do not have the same attributes.')
  return whole
}

/** Makes the farthest corner lie exactly one unit away from the middle. */
export function fitted(geometry: BufferGeometry): BufferGeometry {
  const reach = reachOf([geometry])
  return geometry.scale(1 / reach, 1 / reach, 1 / reach)
}

export function reachOf(shapes: readonly BufferGeometry[]): number {
  const place = new Vector3()
  let farthest = 0
  for (const shape of shapes) {
    const position = shape.getAttribute('position')
    for (let i = 0; i < position.count; i++) farthest = Math.max(farthest, place.fromBufferAttribute(position, i).lengthSq())
  }
  return Math.sqrt(farthest)
}
