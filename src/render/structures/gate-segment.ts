import { GATE_RADIUS } from '../../sim/atlas.ts'
import { ANCHORS } from '../../sim/landmarks/gate.ts'
import { at, type HullBox, mostly } from '../ships/hulls/fittings.ts'
import { evenly } from '../ships/kit/cladding.ts'
import { createDice } from '../ships/kit/dice.ts'
import { type Corner, ring, scaled, standing, symmetric } from '../ships/kit/hull.ts'
import { beam, block, pipe } from '../ships/kit/parts.ts'
import { TONE } from '../ships/kit/tones.ts'
import { addVeins, createBuilding, slabs } from './building.ts'

// Nobody knows who built the gates: slabs of stone as large as houses, held together by
// dark machinery, with light that wanders through their seams.

export const GATE_SEGMENTS = 30
/** Degrees from the middle of a segment to its end. */
export const HALF_ARC = 180 / GATE_SEGMENTS

/** A cut through the hoop: along the way through the gate, and outwards. */
const RIM: Corner[] = [[-36, 34], [36, 34], [52, 12], [46, -16], [24, -34], [-24, -34], [-46, -16], [-52, 12]]
/** The material brings the color, so that the same stone can sleep in the cold and burn in a storm. */
const [VEIN, FURNACE] = ['#c4c4c4', '#ffffff']

/** One piece of the hoop, sitting on the X axis. The whole gate is made of copies of a few. */
export function buildGateSegment(seed: number): HullBox {
  const segment = createBuilding()
  const end = HALF_ARC * 0.97
  // Every piece swells in its middle, which leaves a joint between neighbours.
  const rim = ring(GATE_RADIUS, (degrees) => scaled(RIM, 1 - 0.1 * (degrees / HALF_ARC) ** 4, 1 - 0.16 * (degrees / HALF_ARC) ** 4))
  segment.add('works', rim.core(-HALF_ARC, HALF_ARC, 4, 6), { color: TONE.gunmetal })
  const old = mostly('main', 'second', 0.3, 0.06)
  slabs(segment, rim, [-end, end], [0], { size: 46, seed, swatch: old })
  slabs(segment, rim, [-end, end], [1, 7], { size: 32, seed: seed + 3, swatch: old })
  slabs(segment, rim, [-end, end], [2, 6], { size: 32, seed: seed + 7, swatch: mostly('main', 'dark', 0.3, 0.12) })
  slabs(segment, rim, [-end, end], [3, 5], { size: 28, seed: seed + 9, swatch: mostly('second', 'dark', 0.4, 0.14) })
  for (const side of [2, 6]) addVeins(segment, rim, { side, along: [-end, end], count: 5, step: [3, 0.3], width: 1.5, seed: seed + side, color: VEIN })
  for (const side of [1, 3, 5, 7]) addVeins(segment, rim, { side, along: [-end, end], count: 4, step: [2.4, 0.4], width: 1.6, seed: seed + 20 + side, color: VEIN })
  // The inner side is one long furnace behind bars.
  const mouth = rim.skin.raised(() => 1)
  const bars = rim.skin.raised(() => 4)
  for (const degrees of evenly(-end * 0.86, end * 0.86, 6)) {
    segment.add('glow', beam(mouth.at(...rim.spot(degrees, 4, 0.1)), mouth.at(...rim.spot(degrees, 4, 0.9)), 6, 1.2), { color: FURNACE })
    segment.add('metal', beam(bars.at(...rim.spot(degrees + 0.85, 4, 0)), bars.at(...rim.spot(degrees + 0.85, 4, 1)), 5, 6), { color: TONE.graphite })
  }
  return segment
}

/** What sticks out where a hoop broke: girders that reach into nothing. It grows along +Y from the end of a segment. */
export function buildTornEnd(): HullBox {
  const end = createBuilding()
  const dice = createDice(77)
  const spread = (reach: number): number => (dice() * 2 - 1) * reach
  for (let i = 0; i < 26; i++) {
    const [x, z] = [spread(28), spread(42)]
    const length = (8 + dice() ** 2 * 62) * (1 - Math.hypot(x, z) / 90)
    end.add('metal', beam(at(x, -6, z), at(x + spread(7), length, z + spread(9)), 1.4 + dice() * 3, 1.4 + dice() * 2.6), { color: dice() < 0.4 ? TONE.copper : TONE.steel })
  }
  for (let i = 0; i < 4; i++) {
    const [x, z, bendX, bendZ] = [spread(22), spread(34), spread(20), spread(24)]
    end.add('metal', pipe([at(x, -4, z), at(x, 14, z), at(x + bendX, 28, z + bendZ), at(x + bendX * 1.8, 30 + bendX * 0.6, z + bendZ * 2)], 1.5, 6), { color: TONE.copper })
  }
  for (let i = 0; i < 14; i++) {
    const angle = ((i + 0.5) / 14) * Math.PI * 2
    const slab = block(17, 5.4, 12 + dice() * 34, 0.9, 0.35 + dice() * 0.45).rotateX(-Math.PI / 2).rotateY(Math.PI / 2 - angle)
    end.add('paint', slab.translate(Math.cos(angle) * 30, 0, Math.sin(angle) * 42), { swatch: i % 3 === 1 ? 1 : 0 })
  }
  end.add('works', block(56, 78, 5, 2).rotateX(Math.PI / 2).translate(0, -2, 0), { color: TONE.soot })
  end.add('glow', [[-9, 8, 20, 30], [13, -18, 14, 12], [6, 24, 9, 16]].map(([x, z, width, depth]) => block(width, depth, 3, 1).rotateX(Math.PI / 2).translate(x, 0.6, z)), { color: FURNACE })
  return end
}

/** A spire that holds the gate in its place, pointing up from the top of the hoop. */
export function buildAnchor(): HullBox {
  const anchor = createBuilding()
  const length = ANCHORS.to - ANCHORS.from
  const plan = symmetric([[10, 54], [34, 34], [40, -6], [26, -44]])
  const spire = standing([
    { at: 0, outline: scaled(plan, 0.8) },
    { at: length * 0.16, outline: scaled(plan, 1.14) },
    { at: length * 0.5, outline: scaled(plan, 0.74, 0.8) },
    { at: length, outline: scaled(plan, 0.1, 0.16) },
  ])
  const along: [number, number] = [0, length]
  anchor.add('works', spire.core(...along, 3, 16), { color: TONE.gunmetal })
  slabs(anchor, spire, along, [0, 1, 2], { size: 40, seed: 14, swatch: mostly('main', 'second', 0.3, 0.05), mirrored: true })
  slabs(anchor, spire, along, [3, 7], { size: 34, seed: 19, swatch: mostly('second', 'dark', 0.4, 0.1) })
  for (const side of [0, 1, 2, 5, 6]) addVeins(anchor, spire, { side, along: [6, length * 0.86], count: 7, step: [26, 0.34], width: 1.5, seed: 25 + side, color: VEIN })
  anchor.add('metal', pipe([at(0, length - 4, 0), at(0, length + 90, 0)], 1.6), { color: TONE.steel })
  return anchor.move(0, ANCHORS.from)
}
