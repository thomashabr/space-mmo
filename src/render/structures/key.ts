import { type BufferGeometry, ExtrudeGeometry, IcosahedronGeometry, Matrix4, Path, Quaternion, Shape, Vector2, Vector3 } from 'three'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { BIT, BOW, ringAt, SHAFT } from '../../sim/landmarks/key.ts'
import type { CastFinish } from '../flotsam/cast.ts'
import { at } from '../ships/hulls/fittings.ts'
import { loft, loop } from '../ships/kit/loft.ts'
import { around, beam, turned } from '../ships/kit/parts.ts'
import type { Chore } from './building.ts'

// The key of the Birdcage, almost two kilometers of gold. It was made by somebody with time
// for ornaments and much larger hands. Its solid parts are in src/sim/landmarks.

/** Gold that nobody has touched for a very long time. */
export const KEY_LOOK: CastFinish = {
  colors: ['#ffffff', '#d8a446', '#ffdf98', '#4a3212'],
  patina: '#3d7258',
  age: 0.36,
  metalness: 1,
  roughness: 0.36,
  shine: 4.2,
  dents: 1.6,
  scale: 11,
}
const GOLD = { swatch: 1 }
const POLISHED = { swatch: 2 }
const ENGRAVED = { swatch: 3 }

/** Longest side of a triangle on a flat part, in meters. The shade in its corners needs some of them. */
const FLAT = 17

/** Half a cut through a ring of the bow, outwards and to the side. A groove for the pearls runs along the outside. */
const HALF_RIM = [[29, 0], [29, 7], [35, 9], [35, 13], [30, 16], [28, 23], [21, 29], [12, 33], [0, 35], [-13, 33], [-23, 27], [-29, 19], [-32, 10], [-33, 0]] as const
const RIM = [...HALF_RIM, ...HALF_RIM.slice(1, -1).toReversed().map(([out, side]) => [out, -side] as const)]
const RIBS = 132
const PEARLS = 48

/** Knob on the outside of every ring: height above it, and radius. */
const KNOB = [[-8, 20], [4, 24], [10, 24], [15, 14], [21, 13], [30, 21], [42, 25], [54, 21], [64, 10], [69, 9], [73, 12], [78, 12], [84, 7], [88, 1]] as const

const addRing = (degrees: number): Chore => (key) => {
  const { y, z } = ringAt(degrees)
  const onRing = (turn: number, out: number, side: number): Vector3 => {
    const angle = turn * Math.PI * 2
    return at(side, y + Math.sin(angle) * (BOW.radius + out), z + Math.cos(angle) * (BOW.radius + out))
  }
  key.add('paint', loop(Array.from({ length: RIBS }, (_, i) => RIM.map(([out, side]) => onRing(i / RIBS, out, side)))), GOLD)
  for (let i = 0; i < PEARLS; i++) {
    const { x, y: height, z: depth } = onRing((i + 0.5) / PEARLS, 32, 0)
    key.add('paint', new IcosahedronGeometry(i % 6 === 0 ? 8.6 : 5.8, 1).translate(x, height, depth), POLISHED)
  }
  const outwards = at(0, Math.sin((degrees / 180) * Math.PI), Math.cos((degrees / 180) * Math.PI))
  const tip = at(0, y, z).addScaledVector(outwards, BOW.radius + 34)
  key.add('paint', turned(KNOB, 28).applyMatrix4(new Matrix4().compose(tip, new Quaternion().setFromUnitVectors(at(0, 0, 1), outwards), at(1, 1, 1))), GOLD)
}

/** All three rings grow out of a ball like that on top of a stair post. */
const addBall: Chore = (key) => {
  const lobes = 9
  const ball = Array.from({ length: 25 }, (_, row) => {
    const angle = 0.12 + (row / 24) * (Math.PI - 0.24)
    return Array.from({ length: lobes * 8 }, (__, i) => {
      const turn = (i / (lobes * 8)) * Math.PI * 2
      const radius = Math.sin(angle) * 74 * (0.88 + 0.12 * Math.abs(Math.sin((turn * lobes) / 2)) ** 0.7)
      return at(Math.cos(turn) * radius, Math.sin(turn) * radius, BOW.z - Math.cos(angle) * 70)
    })
  })
  key.add('paint', loft(ball), GOLD)
}

/** Collars behind the bow, then a rope of gold, then more collars in front of the bit. */
const HILT = [[-472, 30], [-464, 56], [-454, 63], [-441, 63], [-433, 54], [-419, 47], [-411, 58], [-405, 77], [-393, 82], [-381, 77], [-375, 58], [-362, 49], [-350, 50], [-344, 44]] as const
const COLLARS = [[424, 44], [430, 50], [442, 49], [450, 60], [458, 65], [471, 65], [479, 58], [487, 51], [501, 49], [509, 58], [515, 77], [527, 82], [539, 77], [545, 58], [553, 49], [572, 45]] as const
/** The open end, where the pin of the lock went. */
const TIP = [[884, 45], [890, 54], [900, 59], [912, 59], [921, 52], [932, 48], [SHAFT.to, 42], [SHAFT.to, 25], [872, 25]] as const
const ROPE = { from: -346, to: 426, strands: 4, depth: 6.5, turns: 2.6 } as const

const addShaft: Chore = (key) => {
  const plain = Array.from({ length: 23 }, (_, i) => [572 + (i / 22) * 312, 45] as const)
  key.add('paint', [turned(HILT, 44), turned([...COLLARS, ...plain.slice(1), ...TIP.slice(1)], 44)], GOLD)
  for (const z of [-393, 527]) key.add('paint', around(new IcosahedronGeometry(7, 1).translate(0, 82, z), 22), POLISHED)
}

const addRope: Chore = (key) => {
  const rows = 96
  const sides = 48
  key.add('paint', loft(Array.from({ length: rows + 1 }, (_, row) => {
    const t = row / rows
    return Array.from({ length: sides }, (__, i) => {
      const turn = (i / sides) * Math.PI * 2
      // The strands sink into the collars at both ends.
      const depth = ROPE.depth * Math.min(1, Math.min(t, 1 - t) * 14)
      const radius = SHAFT.radius - depth + depth * 2 * Math.abs(Math.cos((turn * ROPE.strands) / 2 + t * ROPE.turns * Math.PI * 2)) ** 0.7
      return at(Math.cos(turn) * radius, Math.sin(turn) * radius, ROPE.from + (ROPE.to - ROPE.from) * t)
    })
  })), GOLD)
}

/** The outline of the bit along the shaft and away from it. `inset` moves every edge towards the inside. */
function outlineOf(inset: number): Vector2[] {
  const { from, to, depth, notches } = BIT
  const [top, bottom] = [-SHAFT.radius + 16, inset - depth]
  return [
    [from + inset, top],
    [from + inset, bottom],
    ...notches.flatMap(({ z, width, depth: deep }) => {
      const half = width / 2 + inset
      return [[z - half, bottom], [z - half, bottom + deep], [z + half, bottom + deep], [z + half, bottom]]
    }),
    [to - inset, bottom],
    [to - inset, top],
  ].map(([z, y]) => new Vector2(z, y))
}

/** A star with short, thick rays, so that a ship fits through. */
const starOf = (grown: number): Vector2[] =>
  Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI / 2 + (i / 10) * Math.PI * 2
    const radius = BIT.star.radius * (i % 2 ? 0.8 : 1.28) + grown
    return new Vector2(BIT.star.z + Math.cos(angle) * radius, BIT.star.y + Math.sin(angle) * radius)
  })

const BEVEL = 5

const addBit: Chore = (key) => {
  const outline = new Shape(outlineOf(0))
  outline.holes.push(new Path(starOf(0)))
  const depth = (BIT.thickness - BEVEL) * 2
  const plate = new ExtrudeGeometry(outline, { depth, steps: 3, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: -BEVEL, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, -depth / 2)
  // Drawn flat on paper, then stood up below the shaft.
  const upright = new Matrix4().makeBasis(at(0, 0, 1), at(0, 1, 0), at(-1, 0, 0))
  key.add('paint', new TessellateModifier(FLAT, 6).modify(plate.applyMatrix4(upright)), GOLD)
}

const addEngravings: Chore = (key) => {
  const engrave = (points: Vector2[], isClosed: boolean, width: number, fitting: { swatch: number }): BufferGeometry[] | void => {
    for (const side of [-1, 1]) {
      const spots = points.map(({ x, y }) => at(side * BIT.thickness, y, x))
      const pairs = isClosed ? spots.map((spot, i) => [spot, spots[(i + 1) % spots.length]]) : spots.slice(1).map((spot, i) => [spots[i], spot])
      key.add('paint', pairs.map(([a, b]) => beam(a, b, width, width)), fitting)
    }
  }
  engrave(outlineOf(12), false, 6, POLISHED)
  engrave(outlineOf(19), false, 2.4, ENGRAVED)
  engrave(starOf(13), true, 6, POLISHED)
  engrave(starOf(20), true, 2.4, ENGRAVED)
}

export const KEY: readonly Chore[] = [...BOW.angles.map(addRing), addBall, addShaft, addRope, addBit, addEngravings]
