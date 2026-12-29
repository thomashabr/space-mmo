import type { Flotsam, World, WorldEvent } from '../types.ts'
import { FLOTSAM } from './kinds.ts'

/** Damage it takes to break something. */
const toughnessOf = ({ thing, size }: Flotsam): number => FLOTSAM[thing].toughness * size * size

/** Nobody has to remember what is still whole, only what has been done to the rest. */
export const isGone = (world: World, flotsam: Flotsam): boolean => (world.worn[flotsam.id] ?? 0) >= toughnessOf(flotsam)

export function breakUp(world: World, flotsam: Flotsam, shipId: number, events: WorldEvent[]): void {
  world.worn[flotsam.id] = toughnessOf(flotsam)
  world.flotsam = world.flotsam.filter((other) => other !== flotsam)
  events.push({ type: 'flotsamBroken', flotsam, shipId })
}

/** Every hit counts, no matter how long ago the last one was. */
export function strike(world: World, flotsam: Flotsam, damage: number, shipId: number, events: WorldEvent[]): void {
  if (isGone(world, flotsam)) return
  world.worn[flotsam.id] = (world.worn[flotsam.id] ?? 0) + damage
  if (isGone(world, flotsam)) breakUp(world, flotsam, shipId, events)
}
