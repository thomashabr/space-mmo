import { beads } from '../giant-shape.ts'
import { type Vec3, vec3 } from '../math.ts'
import type { Sphere } from '../types.ts'
import { ring } from './spheres.ts'

/** Arms of a station where big ships lie: directions around its axis, height, and meters from the axis. */
export const PIERS = { angles: [0.35, 1.955, 3.491, 5.096], height: -4, from: 150, to: 330 } as const

/** A ring lying flat at a certain height. */
const plate = (radius: number, height: number, thickness: number, count: number): Sphere[] =>
  ring(radius, thickness, count).map(({ position }) => ({ position: vec3(position.x, height, position.y), radius: thickness }))

const column = (from: number, to: number, thickness: number): Sphere[] => beads(vec3(0, from, 0), vec3(0, to, 0), thickness, thickness)

/** A needle, a plate with a city on it, a tower above, and four piers. */
export const station: Sphere[] = [
  ...column(-322, -262, 10),
  ...column(-248, -100, 28),
  ...column(-62, -44, 58),
  ...plate(158, -2, 24, 34),
  ...plate(118, 6, 30, 22),
  ...column(36, 56, 78),
  ...column(96, 180, 36),
  ...column(208, 350, 16),
  ...PIERS.angles.flatMap((angle) => {
    const on = (reach: number): Vec3 => vec3(Math.cos(angle) * reach, PIERS.height, Math.sin(angle) * reach)
    return beads(on(PIERS.from + 30), on(PIERS.to), 12, 14)
  }),
]
