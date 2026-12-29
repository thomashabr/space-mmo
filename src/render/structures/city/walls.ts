import { BoxGeometry, BufferAttribute, type BufferGeometry, CylinderGeometry, LatheGeometry, Vector2 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Shapes for the city. Every corner knows where on its wall it is, so that the windows
// have the same size on a small house and on the largest tower.

/** Which measure of a stretched copy runs along a wall. Roofs have no windows. */
const WALL = { x: 0, z: 1, roof: 2 } as const

/** Position on the wall and the measure along it. */
function markWalls(shape: BufferGeometry, mark: (i: number) => [along: number, height: number, wall: number]): BufferGeometry {
  const count = shape.getAttribute('position').count
  const walls = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) walls.set(mark(i), i * 3)
  shape.setAttribute('aWall', new BufferAttribute(walls, 3))
  shape.deleteAttribute('uv')
  return shape
}

/** A box from `from` to `to` on the way up, as wide as the shares say. */
function storey(from: number, to: number, width: number, depth: number, x = 0, z = 0): BufferGeometry {
  const box = new BoxGeometry(width, to - from, depth).translate(x, (from + to) / 2, z)
  const [position, normal] = [box.getAttribute('position'), box.getAttribute('normal')]
  return markWalls(box, (i) => {
    if (Math.abs(normal.getY(i)) > 0.5) return [position.getX(i), position.getZ(i), WALL.roof]
    return Math.abs(normal.getX(i)) > 0.5 ? [position.getZ(i), position.getY(i), WALL.z] : [position.getX(i), position.getY(i), WALL.x]
  })
}

function needle(from: number, to: number, bottom: number, top: number, sides: number): BufferGeometry {
  const shape = new CylinderGeometry(top, bottom, to - from, sides, 1).toNonIndexed().translate(0, (from + to) / 2, 0)
  shape.computeVertexNormals()
  const [position, normal] = [shape.getAttribute('position'), shape.getAttribute('normal')]
  return markWalls(shape, (i) => {
    const [nx, nz] = [normal.getX(i), normal.getZ(i)]
    const isRoof = Math.abs(normal.getY(i)) > 0.9
    return [position.getX(i) * nz - position.getZ(i) * nx, position.getY(i), isRoof ? WALL.roof : WALL.x]
  })
}

const join = (parts: BufferGeometry[]): BufferGeometry => mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)))

/** Towers one meter wide and high, to be stretched. They grow upwards from zero. */
export const createTowers = (): BufferGeometry[] => [
  join([storey(0, 0.42, 1, 1), storey(0.42, 0.68, 0.78, 0.8), storey(0.68, 0.87, 0.54, 0.58), needle(0.87, 1, 0.16, 0.01, 6)]),
  join([storey(0, 0.72, 1, 0.62), storey(0, 0.9, 0.58, 1), storey(0.9, 1, 0.2, 0.3)]),
  join([storey(0, 0.93, 0.42, 0.9, -0.29), storey(0, 0.78, 0.42, 0.9, 0.29), storey(0.3, 0.36, 0.5, 0.5), storey(0.6, 0.66, 0.5, 0.5), needle(0.93, 1, 0.05, 0.01, 4).translate(-0.29, 0, 0)]),
  join([needle(0, 0.6, 0.5, 0.44, 10), needle(0.6, 0.66, 0.56, 0.56, 10), needle(0.66, 0.86, 0.34, 0.26, 10), needle(0.86, 1, 0.1, 0.01, 6)]),
  join([storey(0, 1, 0.7, 0.7), storey(0.12, 0.5, 0.96, 0.4), storey(0.3, 0.78, 0.4, 0.96)]),
]

export const createHouse = (): BufferGeometry => join([storey(0, 0.8, 1, 1), storey(0.8, 1, 0.5, 0.6)])

/** A ring lying flat. `outline` goes once around its cross-section: meters from its middle line and up. */
export function createStreet(radius: number, outline: readonly (readonly [number, number])[], segments: number): BufferGeometry {
  const corners = [...outline, outline[0]]
  const around = Math.PI * 2 * (radius + Math.max(...outline.map(([aside]) => aside)))
  // Every wall of its own, otherwise the light would run around the edges.
  return join(corners.slice(1).map((to, k) => {
    const from = corners[k]
    const wall = new LatheGeometry([new Vector2(radius + from[0], from[1]), new Vector2(radius + to[0], to[1])], segments)
    const isRoof = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) * 1.2
    const position = wall.getAttribute('position')
    const uv = wall.getAttribute('uv')
    return markWalls(wall, (i) => [uv.getX(i) * around, position.getY(i), isRoof ? WALL.roof : WALL.x])
  }))
}
