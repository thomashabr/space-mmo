import { type BufferGeometry, IcosahedronGeometry, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { type Stone, STONES } from '../../sim/stone.ts'

function sculpt({ surface, proportions }: Stone, detail: number): BufferGeometry {
  const raw = new IcosahedronGeometry(1, detail)
  raw.deleteAttribute('uv')
  raw.deleteAttribute('normal')
  const geometry = mergeVertices(raw)
  const position = geometry.getAttribute('position')
  const p = new Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).normalize()
    p.multiplyScalar(surface(p.x, p.y, p.z))
    position.setXYZ(i, p.x * proportions.x, p.y * proportions.y, p.z * proportions.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** The first few stones, each of them in versions from the finest to the coarsest. */
export const createRockShapes = (count: number, details: readonly number[]): BufferGeometry[][] =>
  STONES.slice(0, count).map((stone) => details.map((detail) => sculpt(stone, detail)))
