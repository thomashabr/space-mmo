// Bodies of the giants of the pirates. The graphics build their hulls around the same
// points, so what you see is what you can hit.

import { FLAGSHIPS } from './flagship-specs.ts'
import { beads, type GiantSpec, gun, guns, mirrored, pair } from './giant-shape.ts'
import { vec3 } from './math.ts'
import type { GiantKind } from './types.ts'

const PIRATE_PARTS: GiantSpec['parts'] = { gun: 'turret', cover: 'generator', heart: 'heart' }

export const GIANTS: Record<GiantKind, GiantSpec> = {
  /** The bone breaker: the skeleton of a bird with a burning heart between its ribs. */
  bonebreaker: {
    speed: 13,
    orbit: 1500,
    reach: 250,
    hull: [
      ...beads(vec3(0, -14, -222), vec3(0, 6, -178), 5, 15),
      ...beads(vec3(0, 8, -172), vec3(0, 12, -138), 19, 17),
      ...beads(vec3(0, 14, -128), vec3(0, 26, -78), 11, 14),
      ...beads(vec3(0, 28, -70), vec3(0, 22, 88), 15, 15),
      ...beads(vec3(0, 16, 104), vec3(0, 14, 178), 25, 22),
      ...mirrored(beads(vec3(20, 30, -58), vec3(118, 46, -30), 11, 9)),
      ...mirrored(beads(vec3(122, 45, -26), vec3(198, 18, 74), 9, 6)),
    ],
    cage: [
      ...beads(vec3(0, -12, -52), vec3(0, -14, 28), 40, 38),
    ],
    parts: PIRATE_PARTS,
    guns: [gun(vec3(0, 29, -104)), gun(vec3(0, 42, 44)), ...guns(vec3(66, 50, -46)), ...guns(vec3(27, 2, 138), vec3(1, -0.35, 0))],
    covers: [...pair(vec3(124, 60, -26)), vec3(0, 52, 128)],
    heart: vec3(0, -13, -12),
    hangar: { exit: vec3(0, -34, 150), crew: ['vulture', 'vulture'], total: 6 },
    loot: [['crystal', 6], ['iron', 6]],
    dying: 5.5,
  },
  /** A freighter carrying what the pirates took: a truss with pods, a bridge in front and engines behind. */
  marabou: {
    speed: 17,
    orbit: 1100,
    reach: 150,
    hull: [
      ...beads(vec3(0, 4, -122), vec3(0, 6, -84), 10, 15),
      ...beads(vec3(0, 0, -76), vec3(0, 0, 44), 11, 11),
      ...mirrored(beads(vec3(23, -3, -52), vec3(23, -3, 26), 14, 14)),
      ...beads(vec3(0, 2, 58), vec3(0, 2, 112), 19, 21),
    ],
    cage: [],
    parts: PIRATE_PARTS,
    guns: [gun(vec3(0, 24, -88)), gun(vec3(0, 13, -12)), gun(vec3(0, -14, 8), vec3(0, -1, 0))],
    covers: [vec3(0, 40, 92)],
    heart: vec3(0, -26, 86),
    hangar: { exit: vec3(0, -20, 40), crew: ['vulture'], total: 3 },
    loot: [['iron', 5], ['ice', 5], ['glass', 5], ['crystal', 3]],
    dying: 5.5,
  },
  ...FLAGSHIPS,
}
