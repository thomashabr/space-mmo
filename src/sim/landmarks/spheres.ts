import { type Vec3, vec3 } from '../math.ts'
import type { Sphere } from '../types.ts'

// Large bodies are chains of spheres, which makes every test simple and fast.

/** Spheres of one size along a line, `step` meters apart at most. */
export function chain(from: Vec3, to: Vec3, radius: number, step = radius): Sphere[] {
  const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / step))
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count
    return { position: vec3(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t), radius }
  })
}

export const ring = (radius: number, thickness: number, count: number): Sphere[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2
    return { position: vec3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0), radius: thickness }
  })
