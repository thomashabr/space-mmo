import { type Vec3, vec3 } from '../math.ts'
import type { Sphere } from '../types.ts'
import { chain } from './spheres.ts'

// The Chandelier: a city of rings around a spine, larger than any moon base and hung up
// in the dark. All numbers are meters from its middle, and its front looks towards -Z.

/** Lit streets in a circle. Towers hang below all of them and stand on some. */
export const TIERS = [
  { radius: 1250, height: 1480, width: 230, thickness: 90 },
  { radius: 3300, height: 420, width: 430, thickness: 150 },
  { radius: 2300, height: -520, width: 330, thickness: 120 },
  { radius: 1250, height: -1380, width: 260, thickness: 100 },
] as const

/** From the tip of the needle to the tip of the crown. */
export const SPINE = { bottom: -3700, top: 3100, radius: 210 } as const

/** The way in: a lit jetty and the ring at its end. Whoever flies through is a guest of the city. */
export const DOCK = { height: 200, from: -3300, to: -5500, ring: 190 } as const

/** Everything a ship could bump into on its way around the city. The towers are packed so tightly that they count as one. */
export const city: Sphere[] = [
  ...chain(vec3(0, SPINE.bottom + 900, 0), vec3(0, SPINE.top - 700, 0), SPINE.radius, 260),
  ...TIERS.flatMap(({ radius, height, width }) => circle(radius, height, width * 0.5).concat(circle(radius, height - width * 0.8, width * 0.42))),
  ...[-1, 1].flatMap((side) => chain(vec3(side * 150, DOCK.height, DOCK.from), vec3(side * 150, DOCK.height, DOCK.to + 260), 34, 60)),
]

function circle(radius: number, height: number, thickness: number): Sphere[] {
  const count = Math.ceil((Math.PI * 2 * radius) / (thickness * 1.3))
  return Array.from({ length: count }, (_, i): Sphere => {
    const angle = (i / count) * Math.PI * 2
    const position: Vec3 = vec3(Math.cos(angle) * radius, height, Math.sin(angle) * radius)
    return { position, radius: thickness }
  })
}
