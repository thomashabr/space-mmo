// Bodies of the flagships, made to measure for the models in src/render/ships/titans.

import { beads, type GiantSpec, gun, guns, mirrored, pair } from './giant-shape.ts'
import { vec3 } from './math.ts'
import type { FlagshipKind, Sphere } from './types.ts'

/** What both have in common. They hold their position for as long as the battle lasts, and their fleet comes from elsewhere. */
const FLAGSHIP = {
  speed: 0,
  orbit: Infinity,
  cage: [],
  parts: { gun: 'battery', cover: 'projector', heart: 'reactor' },
  hangar: { exit: vec3(), crew: [], total: 0 },
  loot: [['iron', 10], ['crystal', 8]],
  dying: 9,
} satisfies Partial<GiantSpec>

/** Meters from the blade of the Meridian down to the ends of its towers, at a certain point along it. */
const depthAt = (z: number): number => 45 + 420 * Math.exp(-(((z - 150) / 220) ** 2)) + 80 * Math.exp(-(((z - 490) / 110) ** 2))

/** Towers that hang from the blade, one street after another: a wide block below the hull and slim ends further down. */
function city(from: number, to: number, street: number): Sphere[] {
  const spheres: Sphere[] = []
  for (let z = from; z <= to; z += street) {
    const depth = depthAt(z)
    const knee = -46 - depth * 0.5
    spheres.push(...beads(vec3(0, -58, z), vec3(0, knee, z), 50, 46))
    if (depth > 120) spheres.push(...beads(vec3(0, knee - 30, z), vec3(0, -16 - depth, z), 36, 30))
  }
  return spheres
}

export const FLAGSHIPS: Record<FlagshipKind, GiantSpec> = {
  /** A blade with a city hanging below it. */
  meridian: {
    ...FLAGSHIP,
    reach: 770,
    hull: [
      ...beads(vec3(0, 0, -716), vec3(0, 0, -560), 12, 24),
      ...beads(vec3(0, -2, -530), vec3(0, -4, 660), 38, 52),
      ...mirrored(beads(vec3(40, -2, -210), vec3(74, -4, 640), 38, 46)),
      ...beads(vec3(0, 50, 260), vec3(0, 58, 480), 30, 34),
      ...city(-430, 590, 78),
    ],
    guns: [gun(vec3(0, 29, -330)), gun(vec3(0, 34, 30)), ...guns(vec3(46, 31, -120)), ...guns(vec3(66, 37, 330)), ...guns(vec3(66, 36, 590))],
    covers: [vec3(0, 40, -500), ...pair(vec3(142, 0, 470)), vec3(0, -487, 150)],
    heart: vec3(0, 52, 160),
  },
  /** Two jaws around a furnace and a mountain of engines behind them. */
  hunger: {
    ...FLAGSHIP,
    reach: 760,
    hull: [
      // The upper jaw and the body behind it
      ...beads(vec3(0, 20, -480), vec3(0, 34, -380), 20, 40),
      ...beads(vec3(0, 42, -340), vec3(0, 40, -150), 50, 56),
      ...mirrored(beads(vec3(40, 28, -340), vec3(50, 32, -150), 36, 40)),
      ...beads(vec3(0, 14, 10), vec3(0, 10, 170), 60, 84),
      ...beads(vec3(0, 10, 250), vec3(0, 12, 590), 112, 142),
      // The lower one
      ...beads(vec3(0, -92, -685), vec3(0, -104, -600), 16, 38),
      ...beads(vec3(0, -118, -560), vec3(0, -112, 130), 52, 48),
      ...mirrored(beads(vec3(54, -106, -540), vec3(46, -98, 60), 40, 36)),
      // Chimneys
      ...beads(vec3(0, 170, 330), vec3(0, 226, 560), 50, 54),
    ],
    guns: [
      gun(vec3(0, 76, -390)),
      gun(vec3(0, 97, -160)),
      ...guns(vec3(88, 34, -170), vec3(1, 0.3, 0)),
      ...guns(vec3(122, 44, 300), vec3(1, 0.25, 0)),
      ...guns(vec3(96, -104, -330), vec3(1, -0.15, 0)),
    ],
    covers: [...pair(vec3(195, 10, 460)), vec3(0, 174, 640), vec3(0, -186, 470)],
    // Right in its throat
    heart: vec3(0, -42, -130),
  },
}
