import { type BufferGeometry, Color, Vector3 } from 'three'
import type { HullId } from '../../../sim/types.ts'
import { LAMP } from '../hulls/fittings.ts'
import { Assembly } from '../kit/assembly.ts'
import { loft, loop, type Rib } from '../kit/loft.ts'
import { around as copiesOf, hoop, pipe, turned } from '../kit/parts.ts'
import { TONE } from '../kit/tones.ts'
import { addConsole, type BridgeBox, type BridgeLayer, type ConsoleColors } from './console.ts'
import { around } from './shape.ts'

// Every ship looks at the stars through other windows. All of them close behind the
// captain, because the view is free and the hull only follows it.

interface CabinLook extends ConsoleColors {
  wall: string
  frame: string
}

type Corner = readonly [reach: number, height: number]

/** Carries a cross-section around the captain. Few steps make flat panes, many a round wall. */
const ring = (from: number, to: number, steps: number, section: (degrees: number) => readonly Corner[]): BufferGeometry =>
  loft(
    Array.from({ length: steps + 1 }, (_, i) => {
      const degrees = from + ((to - from) * i) / steps
      return section(degrees).map(([reach, height]) => around(degrees, reach, height))
    }),
  )

/** A beam along a path. It is `depth` thick as seen from the captain and `width` wide, both may change along the way. */
function strut(path: readonly Vector3[], width: (t: number) => number, depth: (t: number) => number, sides = 8): BufferGeometry {
  const ribs: Rib[] = path.map((point, i) => {
    const along = new Vector3().subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize()
    const outward = point.clone().addScaledVector(along, -point.dot(along)).normalize()
    const aside = new Vector3().crossVectors(outward, along)
    const t = i / (path.length - 1)
    return Array.from({ length: sides }, (_, k) => {
      const angle = ((k + 0.5) / sides) * Math.PI * 2
      const [x, y] = [Math.cos(angle), Math.sin(angle)]
      // Halfway between a circle and a box, so that edges catch a line of light.
      const stretch = 0.5 / Math.max(Math.abs(x), Math.abs(y)) + 0.12
      return point.clone().addScaledVector(aside, x * stretch * width(t)).addScaledVector(outward, y * stretch * depth(t))
    })
  })
  return loft(ribs)
}

const even = (size: number) => (): number => size
const straight = (from: Vector3, to: Vector3): Vector3[] => [from, from.clone().lerp(to, 0.5), to]

/** A flat lid above or below, thick enough to be seen from inside. */
const lid = (radius: number, height: number): BufferGeometry =>
  turned([[height, 0.01], [height, radius], [height + 0.1, radius], [height + 0.1, 0.01]], 32).rotateX(-Math.PI / 2)

const lamp = (at: Vector3, radius: number): BufferGeometry =>
  turned([[-0.006, radius], [0.004, radius], [0.007, radius * 0.6]], 10).lookAt(at.clone().negate()).translate(at.x, at.y, at.z)

/** Cables and small lamps along the walls next to the captain. */
function furnish(bridge: BridgeBox, reach: number, heights: readonly number[], accent: string): void {
  for (const [i, height] of heights.entries()) {
    const path = Array.from({ length: 9 }, (_, k) => around(88 + k * 12, reach - 0.03 - (i % 2) * 0.02, height + Math.sin(k * 1.3 + i) * 0.012))
    bridge.add('soft', pipe(path, 0.012 + (i % 3) * 0.005, 6), { color: i % 3 === 0 ? accent : TONE.hose, mirrored: true })
  }
  for (const [i, degrees] of [92, 98, 104, 122, 128].entries()) {
    bridge.add('glow', lamp(around(degrees, reach - 0.05, 0.16), 0.012), { color: new Color(i === 1 ? LAMP.starboard : LAMP.cabin).multiplyScalar(0.55), mirrored: true })
  }
}

/** Slits between thick lips of armor, the way battleships look at the world. */
function buildCasemate(bridge: BridgeBox, { wall, frame, accent }: CabinLook): void {
  const posts = [-82, -49, -16.5, 16.5, 49, 82]
  const panes = (section: readonly Corner[]) => posts.slice(1).map((to, i) => ring(posts[i], to, 1, () => section))
  bridge.add('paint', panes([[2.1, -1.15], [2.1, -0.5], [1.8, -0.43], [1.56, -0.56], [1.5, -1.15]]), { color: wall })
  bridge.add('paint', panes([[2.1, 0.5], [2.1, 1.25], [1.4, 1.25], [1.46, 0.72], [1.7, 0.5], [1.84, 0.46]]), { color: wall })
  // A narrow strip of paint tells everybody where the armor begins.
  bridge.add('soft', panes([[1.482, 0.7], [1.482, 0.725], [1.44, 0.735], [1.44, 0.7]]), { color: accent })
  for (const degrees of posts) {
    bridge.add('metal', strut(straight(around(degrees, 1.86, -0.6), around(degrees * 0.985, 1.74, 0.66)), even(0.13), even(0.24)), { color: frame })
    for (const height of [-0.36, -0.2, 0.2, 0.36]) bridge.add('metal', lamp(around(degrees * 0.995, 1.665 - height * 0.05, height), 0.014), { color: TONE.steel })
  }
  bridge.add('works', ring(82, 278, 9, () => [[2.1, -1.2], [2.1, 1.25], [1.9, 1.25], [1.9, -1.2]]), { color: frame })
  bridge.add('paint', [[0.42, 0.98], [-0.98, -0.34]].map(([low, high]) => ring(86, 274, 8, () => [[1.92, low], [1.92, high], [1.86, high - 0.04], [1.86, low + 0.04]])), { color: wall })
  bridge.add('works', lid(2.1, 1.12), { color: frame })
  bridge.add('metal', lid(2.1, -1.3), { color: TONE.graphite })
  for (const degrees of [-49, -16.5, 16.5, 49]) bridge.add('metal', strut(straight(around(degrees, 1.5, 1.02), around(degrees, 0.3, 1.1)), even(0.1), even(0.12)), { color: frame })
  furnish(bridge, 1.86, [0.3, 0.24, 0.05, -0.02, -0.16], accent)
}

/** One round window as large as the room behind it. */
function buildRotunda(bridge: BridgeBox, { wall, frame, accent }: CabinLook): void {
  const window = { z: -1.36, radius: 1.5 }
  bridge.add('paint', hoop([[-1.55, 1.95], [2, 1.95], [2, 1.74], [-1.2, 1.74], [-1.3, 1.62], [-1.42, window.radius], [-1.55, window.radius + 0.05]], 64), { color: wall })
  bridge.add('metal', hoop([[-1.42, 1.56], [-1.3, 1.6], [-1.27, 1.57], [-1.36, 1.49], [-1.42, 1.485]], 64), { color: accent })
  for (const z of [-0.75, -0.05, 0.65, 1.35]) bridge.add('metal', hoop([[z - 0.05, 1.78], [z + 0.05, 1.78], [z + 0.035, 1.66], [z - 0.035, 1.66]], 48), { color: frame })
  bridge.add('metal', copiesOf(turned([[-0.01, 0.022], [0.02, 0.022], [0.026, 0.014]], 6).translate(1.68, 0, -1.235), 36), { color: TONE.steel })
  // Four short pointers, so that the window itself is a sight.
  for (const turn of [0, 1, 2, 3]) {
    const pointer = turned([[0, 0.012], [0.3, 0.006]], 6).rotateY(-Math.PI / 2).translate(window.radius, 0, window.z)
    bridge.add('metal', pointer.rotateZ((turn + 0.5) * (Math.PI / 2)), { color: accent })
  }
  bridge.add('works', turned([[1.5, 0.01], [1.5, 1.74], [1.6, 1.74], [1.6, 0.01]], 48), { color: frame })
  bridge.add('metal', loft([-1.2, 1.5].map((z) => [new Vector3(-1.2, -1.24, z), new Vector3(1.2, -1.24, z), new Vector3(1.2, -1.3, z), new Vector3(-1.2, -1.3, z)])), { color: TONE.graphite })
  for (const [i, degrees] of [24, 38, 142, 156].entries()) {
    const path = [-1.2, -0.4, 0.4, 1.4].map((z) => new Vector3(Math.cos((degrees * Math.PI) / 180) * 1.7, Math.sin((degrees * Math.PI) / 180) * 1.7, z))
    bridge.add('soft', pipe(path, 0.02 + (i % 2) * 0.01), { color: TONE.hose })
  }
  for (const degrees of [60, 90, 120]) {
    const at = new Vector3(Math.cos((degrees * Math.PI) / 180) * 1.7, Math.sin((degrees * Math.PI) / 180) * 1.7, -0.4)
    bridge.add('glow', lamp(at, 0.03), { color: new Color(LAMP.cabin).multiplyScalar(0.7) })
  }
}

/** Windows as tall as those of a cathedral. */
function buildNave(bridge: BridgeBox, { wall, frame, accent }: CabinLook): void {
  const pane = 17
  const posts = Array.from({ length: 10 }, (_, i) => (i - 4.5) * pane)
  const [foot, spring, tip, reach] = [-0.72, 0.86, 1.4, 1.85]
  bridge.add('paint', ring(posts[0], posts[9], 27, () => [[2.05, -1.3], [2.05, foot], [1.78, foot + 0.05], [1.6, foot - 0.1], [1.6, -1.3]]), { color: wall })
  for (const degrees of posts) {
    bridge.add('metal', strut(straight(around(degrees, reach, foot - 0.05), around(degrees, reach, spring + 0.12)), even(0.055), even(0.24)), { color: frame })
    // A thin line of gold on the edge that faces the captain
    bridge.add('metal', strut(straight(around(degrees, reach - 0.13, foot), around(degrees, reach - 0.13, spring)), even(0.016), even(0.016), 6), { color: accent })
  }
  for (const degrees of posts.slice(0, -1)) {
    for (const side of [0, 1]) {
      const path = Array.from({ length: 7 }, (_, i) => {
        const t = i / 6
        return around(degrees + (side ? pane - (t * pane) / 2 : (t * pane) / 2), reach, spring + (tip - spring) * Math.sin((t * Math.PI) / 2) ** 0.9)
      })
      bridge.add('metal', strut(path, even(0.05), even(0.22)), { color: frame })
    }
  }
  bridge.add('paint', ring(posts[0], posts[9], 27, () => [[2.05, tip - 0.04], [2.05, 2.3], [1.7, 2.3], [1.76, tip - 0.02]]), { color: wall })
  bridge.add('works', ring(posts[9], 360 + posts[0], 12, () => [[2.05, -1.3], [2.05, 2.3], [1.86, 2.3], [1.86, -1.3]]), { color: frame })
  for (let degrees = 92; degrees <= 268; degrees += 22) {
    bridge.add('paint', strut(straight(around(degrees, 1.84, -1.2), around(degrees, 1.84, 2.2)), even(0.36), even(0.1)), { color: wall })
  }
  bridge.add('metal', lid(2.05, 2.2), { color: frame })
  bridge.add('metal', lid(2.05, -1.4), { color: TONE.graphite })
  furnish(bridge, 1.8, [0.34, 0.02, -0.08], accent)
}

/** Ribs start together below the console, spread and meet again above. */
const rib = (degrees: number, inset: number): Vector3[] =>
  Array.from({ length: 19 }, (_, i) => {
    const t = i / 18
    const swell = Math.sin(t * Math.PI)
    return around(degrees * (0.42 + 0.62 * swell ** 0.8), 1.25 + 0.65 * swell - inset, -1.15 + 2.55 * t)
  })

/** The inside of something that may well be alive. */
function buildRibcage(bridge: BridgeBox, { wall, frame, accent }: CabinLook): void {
  const angles = [-104, -80, -57, -35, -13, 13, 35, 57, 80, 104]
  for (const degrees of angles) {
    bridge.add('paint', strut(rib(degrees, 0), (t) => 0.05 + 0.055 * Math.sin(t * Math.PI), (t) => 0.1 + 0.14 * Math.sin(t * Math.PI), 10), { color: frame })
    bridge.add('glow', strut(rib(degrees, 0.135), even(0.008), even(0.008), 6), { color: new Color(accent).multiplyScalar(0.34) })
  }
  // Skin grows between them where nothing has to be seen.
  const steps = 26
  bridge.add('paint', ring(-112, 112, steps, () => [[1.98, 1.02], [1.7, 1.42], [1.3, 1.5], [1.34, 1.36], [1.62, 1.24], [1.86, 0.98]]), { color: wall })
  bridge.add('paint', ring(-112, 112, steps, () => [[1.98, -1.3], [1.98, -0.74], [1.78, -0.7], [1.52, -0.9], [1.5, -1.3]]), { color: wall })
  const seams = [-0.62, 0.3, 0.72].map((height) => loop(Array.from({ length: 8 }, (_, i) => Array.from({ length: 25 }, (__, k) => around(116 + (k / 24) * 128, 1.82 + Math.cos((i / 8) * Math.PI * 2) * 0.05, height + Math.sin((i / 8) * Math.PI * 2) * 0.05)))))
  bridge.add('metal', seams, { color: frame })
  bridge.add('works', ring(110, 250, 12, () => [[2, -1.3], [2, 1.5], [1.84, 1.5], [1.84, -1.3]]), { color: wall })
  bridge.add('paint', lid(1.5, 1.42), { color: wall })
  bridge.add('metal', lid(2, -1.4), { color: TONE.graphite })
}

const CABINS: Record<HullId, { look: CabinLook; build: (bridge: BridgeBox, look: CabinLook) => void }> = {
  ironclad: { build: buildCasemate, look: { wall: '#56616d', frame: '#3b434b', accent: '#e2702c', padding: '#2c3237' } },
  saturn: { build: buildRotunda, look: { wall: '#a8a294', frame: '#5d6267', accent: '#b08c52', padding: '#3a332c' } },
  obelisk: { build: buildNave, look: { wall: '#4c4236', frame: '#6d5c44', accent: '#c09a58', padding: '#2b2521' } },
  kraken: { build: buildRibcage, look: { wall: '#34364c', frame: '#4d4c68', accent: '#2fc4b8', padding: '#23252f' } },
}

export function buildCabin(hull: HullId): BridgeBox {
  const { build, look } = CABINS[hull]
  const bridge = new Assembly<BridgeLayer>()
  addConsole(bridge, look)
  build(bridge, look)
  return bridge
}
