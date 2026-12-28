import { normalize, type Vec3, vec3 } from './math.ts'
import type { World } from './types.ts'

/**
 * Seeded generator (mulberry32) whose state lives in the world. The same seed
 * always replays the same fight, which tests and a future server rely on.
 */
export function random(world: Pick<World, 'randomState'>): number {
  world.randomState = (world.randomState + 0x6d2b79f5) | 0
  let t = Math.imul(world.randomState ^ (world.randomState >>> 15), 1 | world.randomState)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const randomBetween = (world: Pick<World, 'randomState'>, min: number, max: number): number =>
  min + random(world) * (max - min)

export function randomDirection(world: Pick<World, 'randomState'>): Vec3 {
  const y = randomBetween(world, -1, 1)
  const angle = randomBetween(world, 0, Math.PI * 2)
  const ring = Math.sqrt(1 - y * y)
  return normalize(vec3(Math.cos(angle) * ring, y, Math.sin(angle) * ring))
}
