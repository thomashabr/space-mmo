import { BufferAttribute, type BufferGeometry, CatmullRomCurve3, type Curve, CylinderGeometry, Matrix4, Quaternion, TorusGeometry, TubeGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DOCK, SPINE, TIERS } from '../../../sim/landmarks/city.ts'
import { createStreet } from './walls.ts'

// What holds the city together: streets, the spine, the arms that carry the tiers, the
// jetty with the dock, and the lines of light on all of them.

const ARMS = 12
/** Heights between which the flame of the city burns. */
export const HEARTH = { from: 640, to: 1300 } as const
const UP = new Vector3(0, 1, 0)

export interface Frame {
  /** Walls with windows. */
  walls: BufferGeometry
  /** Bare metal. */
  steel: BufferGeometry
  /** Lines that glow in the light of the windows, and those that show the way. */
  warm: BufferGeometry
  cool: BufferGeometry
}

const spot = (angle: number, radius: number, height: number): Vector3 => new Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius)
const bare = (shape: BufferGeometry): BufferGeometry => {
  const plain = shape.index ? shape.toNonIndexed() : shape
  for (const name of Object.keys(plain.attributes)) if (name !== 'position' && name !== 'normal') plain.deleteAttribute(name)
  return plain
}

const tube = (curve: Curve<Vector3>, radius: number, pieces: number, sides = 6): BufferGeometry => bare(new TubeGeometry(curve, pieces, radius, sides))
const line = (from: Vector3, to: Vector3, radius: number, sides = 6): BufferGeometry => {
  const way = to.clone().sub(from)
  const turn = new Quaternion().setFromUnitVectors(UP, way.clone().normalize())
  return bare(new CylinderGeometry(radius, radius, way.length(), sides, 1).applyMatrix4(new Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), turn, new Vector3(1, 1, 1))))
}

/** `segments` is how finely the largest ring is cut. */
export function buildFrame(segments: number): Frame {
  const walls: BufferGeometry[] = []
  const steel: BufferGeometry[] = []
  const warm: BufferGeometry[] = []
  const cool: BufferGeometry[] = []
  const hoop = (radius: number, height: number, thickness: number): BufferGeometry =>
    bare(new TorusGeometry(radius, thickness, 5, segments).rotateX(Math.PI / 2).translate(0, height, 0))

  for (const { radius, height, width, thickness } of TIERS) {
    const [half, tall] = [width / 2, thickness / 2]
    walls.push(createStreet(radius, [[half, tall * 0.5], [half * 0.9, tall], [-half * 0.9, tall], [-half, tall * 0.5], [-half, -tall * 0.6], [-half * 0.7, -tall], [half * 0.7, -tall], [half, -tall * 0.6]], segments).translate(0, height, 0))
    for (const side of [-1, 1]) warm.push(hoop(radius + side * (half + 3), height + tall * 0.56, 4.5))
    warm.push(hoop(radius, height + tall + 3, 3))
    cool.push(hoop(radius + half * 0.72, height - tall - 5, 3.4))
    // Spokes to the spine
    for (let i = 0; i < ARMS; i++) {
      const angle = (i / ARMS) * Math.PI * 2
      steel.push(line(spot(angle, SPINE.radius * 0.8, height - 60), spot(angle, radius - half * 0.8, height), 17))
      warm.push(line(spot(angle, SPINE.radius, height - 36), spot(angle, radius - half, height + 22), 3))
    }
  }

  // The arms swing out from the crown like those of a chandelier.
  const [crown, wide, deep, low] = TIERS
  for (let i = 0; i < ARMS; i++) {
    // Nobody arrives right behind an arm.
    const angle = ((i + 0.5) / ARMS) * Math.PI * 2
    const arm = new CatmullRomCurve3([
      spot(angle, 60, SPINE.top - 420), spot(angle, 420, SPINE.top - 620), spot(angle, crown.radius + 160, crown.height + 330),
      spot(angle, wide.radius - 620, wide.height + 940), spot(angle, wide.radius + 40, wide.height + 420), spot(angle, wide.radius + 60, wide.height + 30),
    ])
    steel.push(tube(arm, 26, 54, 8))
    cool.push(tube(new CatmullRomCurve3(arm.getPoints(16).map((point) => point.add(new Vector3(0, 30, 0)))), 3.6, 54, 4))
    // Chains sag from one tier to the next.
    for (const [from, to] of [[wide, deep], [deep, low]] as const) {
      const start = spot(angle, from.radius - from.width * 0.4, from.height - 60)
      const end = spot(angle, to.radius + to.width * 0.4, to.height + 40)
      const middle = start.clone().add(end).multiplyScalar(0.5).add(new Vector3(0, -250, 0))
      const chain = new CatmullRomCurve3([start, middle, end])
      steel.push(tube(chain, 10, 20))
      warm.push(tube(new CatmullRomCurve3([start, middle.clone().add(new Vector3(0, 13, 0)), end]), 2.6, 20, 4))
    }
  }

  const { bottom, top, radius } = SPINE
  walls.push(createSpine([[bottom + 700, radius * 0.5], [bottom + 1500, radius], [HEARTH.from, radius]]), createSpine([[HEARTH.to, radius * 1.1], [top - 900, radius * 0.6]]))
  // The flame burns in a cage where the spine is interrupted.
  for (let i = 0; i < 8; i++) {
    const angle = ((i + 0.5) / 8) * Math.PI * 2
    const bar = new CatmullRomCurve3([spot(angle, radius * 0.9, HEARTH.from - 20), spot(angle, 420, (HEARTH.from + HEARTH.to) / 2), spot(angle, radius, HEARTH.to + 20)])
    steel.push(tube(bar, 11, 18))
  }
  steel.push(line(new Vector3(0, top - 900, 0), new Vector3(0, top, 0), 22, 8), line(new Vector3(0, bottom, 0), new Vector3(0, bottom + 760, 0), 26, 8))
  for (let y = -1900; y < HEARTH.from; y += 320) warm.push(hoopAround(radius + 6, y))

  addJetty({ walls, steel, warm, cool })
  return { walls: mergeGeometries(walls), steel: mergeGeometries(steel), warm: mergeGeometries(warm), cool: mergeGeometries(cool) }
}

const hoopAround = (radius: number, height: number): BufferGeometry => bare(new TorusGeometry(radius, 5, 4, 24).rotateX(Math.PI / 2).translate(0, height, 0))

/** Streets around the axis with hardly any middle, one above the other. */
function createSpine(rows: readonly (readonly [height: number, radius: number])[]): BufferGeometry {
  return createStreet(0, [...rows.map(([height, radius]) => [radius, height] as const), [0.1, rows.at(-1)![0]], [0.1, rows[0][0]]], 16)
}

function addJetty({ walls, steel, warm, cool }: Record<keyof Frame, BufferGeometry[]>): void {
  const { height, from, to, ring } = DOCK
  for (const side of [-1, 1]) {
    const at = (x: number, y: number, z: number): Vector3 => new Vector3(side * x, height + y, z)
    steel.push(line(at(150, 0, from + 200), at(150, 0, to), 26, 4))
    warm.push(line(at(124, 14, from + 160), at(124, 14, to + 30), 2.6, 4), line(at(176, 14, from + 160), at(176, 14, to + 30), 2.6, 4))
    steel.push(line(at(150, -20, to + 700), at(60, -560, from + 40), 12))
  }
  // Three rings, each inside of the light of the next
  for (const [step, size, thickness] of [[0, ring + 20, 13], [330, ring + 14, 8], [660, ring + 14, 8]] as const) {
    const shape = new TorusGeometry(size, thickness, 6, 48).translate(0, height, to + step)
    steel.push(bare(shape))
    cool.push(bare(new TorusGeometry(size - thickness - 3, step ? 3 : 5.5, 5, 64).translate(0, height, to + step)))
    if (step === 0) cool.push(bare(new TorusGeometry(size + thickness + 4, 2.6, 5, 64).translate(0, height, to)))
  }
  // Four houses around the outer ring, where the harbor master and his people sit
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4 + 1 / 8) * Math.PI * 2
    const house = createStreet(0, [[34, -40], [34, 40], [0.1, 46], [0.1, -46]], 8).translate(Math.cos(angle) * (ring + 74), height + Math.sin(angle) * (ring + 74), to + 14)
    walls.push(house)
  }
}

/** The steel needs no windows, so it says that it is all roof. */
export function windowless(shape: BufferGeometry): BufferGeometry {
  const count = shape.getAttribute('position').count
  shape.setAttribute('aWall', new BufferAttribute(new Float32Array(count * 3).map((_, i) => (i % 3 === 2 ? 2 : 0)), 3))
  return shape
}
