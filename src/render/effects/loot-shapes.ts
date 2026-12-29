import { BufferAttribute, type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, LatheGeometry, OctahedronGeometry, Quaternion, TorusGeometry, Vector2, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { shapePebble } from '../field/rock-shapes.ts'
import { block, pipe, turned, unpacked } from '../ships/kit/parts.ts'

// Every kind of loot has a shape of its own, so that one can tell from afar what is
// floating there. All of them fit into a sphere of about one and a half meters.

/** Light from inside: facets facing one way are brighter, so the shape stays readable although it glows. */
function shadeFacets(source: BufferGeometry): BufferGeometry {
  const geometry = unpacked(source)
  geometry.computeVertexNormals()
  const normal = geometry.getAttribute('normal')
  const colors = new Float32Array(normal.count * 3)
  for (let i = 0; i < normal.count; i++) {
    const light = 0.22 + 0.9 * Math.max(0, normal.getX(i) * 0.4 + normal.getY(i) * 0.7 + normal.getZ(i) * 0.58) ** 1.6
    colors.fill(light, i * 3, i * 3 + 3)
  }
  return geometry.setAttribute('color', new BufferAttribute(colors, 3))
}

function weld(parts: readonly BufferGeometry[]): BufferGeometry {
  const plain = parts.map((part) => {
    const loose = unpacked(part)
    for (const name of Object.keys(loose.attributes)) if (name !== 'position') loose.deleteAttribute(name)
    return loose
  })
  return shadeFacets(mergeGeometries(plain))
}

const createOre = (): BufferGeometry => shadeFacets(shapePebble('lumps', 2).scale(1.5, 1.5, 1.5))

/** Thick enough to keep the shape in which it dripped out of the rock. */
const createDrop = (): BufferGeometry =>
  shadeFacets(new LatheGeometry([[0, -1.3], [0.72, -1.12], [1.16, -0.55], [1.12, 0.05], [0.66, 0.85], [0.24, 1.55], [0, 2]].map(([x, y]) => new Vector2(x, y)), 9))

const createPearl = (): BufferGeometry => shadeFacets(new IcosahedronGeometry(1.3, 2))

/** Sugar cubes with a blue core. */
const createCube = (): BufferGeometry => weld([block(1.9, 1.9, 1.9, 0.16), block(1.1, 1.1, 1.1, 0.1).rotateY(0.6).translate(1.05, 0.7, 0.6)])

/** A bent plate with a strut still hanging on to it. */
const createScrap = (): BufferGeometry =>
  weld([
    block(2.2, 0.24, 1.8, 0.04),
    block(1.4, 0.22, 1.5, 0.04).rotateZ(0.95).translate(1.45, 0.5, 0.1),
    block(0.5, 0.5, 0.5, 0.05).translate(-0.6, 0.3, -0.4),
    pipe([new Vector3(-1.2, 0.2, 0.5), new Vector3(-0.2, 0.7, 0.9), new Vector3(1.1, 0.1, 1.5)], 0.15),
  ])

/** Windings around a core, straight out of an engine. */
const createCoil = (): BufferGeometry =>
  weld([
    new CylinderGeometry(0.5, 0.5, 2.9, 8).rotateX(Math.PI / 2),
    ...[-0.96, -0.32, 0.32, 0.96].map((z) => new TorusGeometry(1.08, 0.24, 6, 16).translate(0, 0, z)),
  ])

/** Barely lit, but already a star. */
function createSeed(): BufferGeometry {
  const directions = new IcosahedronGeometry(1, 0).getAttribute('position')
  const rays = new Map<string, Vector3>()
  for (let i = 0; i < directions.count; i++) {
    const ray = new Vector3().fromBufferAttribute(directions, i)
    rays.set(ray.toArray().map((value) => value.toFixed(2)).join(), ray)
  }
  const up = new Vector3(0, 1, 0)
  const spikes = [...rays.values()].map((ray, i) => {
    const length = i % 2 ? 1.7 : 1.15
    return new ConeGeometry(0.24, length, 4).translate(0, 0.6 + length / 2, 0).applyQuaternion(new Quaternion().setFromUnitVectors(up, ray))
  })
  return weld([new IcosahedronGeometry(0.85, 1), ...spikes])
}

/** The brilliant cut, simple enough to sparkle at any distance. */
const createDiamond = (): BufferGeometry =>
  weld([new LatheGeometry([[0, -1.25], [1.2, 0.18], [1.2, 0.3], [0.7, 0.74], [0, 0.74]].map(([x, y]) => new Vector2(x, y)), 8)])

/** A gem inside a hoop. Anything this carefully made has to be important. */
const createRelic = (): BufferGeometry =>
  weld([
    new OctahedronGeometry(2.1, 0).scale(1, 1.5, 1),
    new IcosahedronGeometry(0.9, 1),
    ...[0, 1].map((i) => turned([[-0.22, 3.5], [-0.22, 3.9], [0.22, 3.9], [0.22, 3.5], [-0.22, 3.5]], 40).rotateX(i ? Math.PI / 2.6 : 0)),
  ])

/** Builds the shape and says how many of them may be around at once. */
export const LOOT_SHAPES = {
  ore: { create: createOre, limit: 160 },
  drop: { create: createDrop, limit: 120 },
  pearl: { create: createPearl, limit: 120 },
  cube: { create: createCube, limit: 120 },
  scrap: { create: createScrap, limit: 80 },
  coil: { create: createCoil, limit: 60 },
  seed: { create: createSeed, limit: 20 },
  diamond: { create: createDiamond, limit: 120 },
  relic: { create: createRelic, limit: 4 },
} as const

export type LootShape = keyof typeof LOOT_SHAPES
