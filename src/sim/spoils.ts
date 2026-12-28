import { add, addScaled, distance, lengthOf, normalize, scale, sub, type Vec3, vec3 } from './math.ts'
import { offerOf, PART_IDS } from './parts.ts'
import { random } from './random.ts'
import { refit } from './ships.ts'
import { award, owns, ranksOf } from './shop.ts'
import { nearestPlayer } from './targeting.ts'
import type { Egg, World, WorldEvent } from './types.ts'

// What remains of the Firebird: an egg with a part that nobody sells. It lets itself
// be admired for a moment and then flies to the winner.

const REST_SECONDS = 2.6
const TAKE_RANGE = 26
/** For those who already have everything there is to win. */
const CONSOLATION = 25_000

export const TROPHIES = PART_IDS.filter((part) => offerOf(part).trophy)

export const createEgg = (position: Vec3): Egg => ({ position, lastPosition: position, velocity: vec3(0, 6, 0), age: 0 })

export function stepEgg(world: World, dt: number, events: WorldEvent[]): void {
  const { raid } = world
  if (!raid?.egg) return
  const { egg } = raid
  egg.age += dt
  egg.lastPosition = egg.position
  const winner = nearestPlayer(world, egg.position)
  if (winner && egg.age > REST_SECONDS) {
    const way = sub(winner.position, egg.position)
    // Always a little faster than the ship, however far away it already is.
    const speed = Math.min(60 + lengthOf(way) * 0.9, 900) + lengthOf(winner.velocity)
    egg.velocity = addScaled(egg.velocity, sub(scale(normalize(way), speed), egg.velocity), 1 - Math.exp(-2.6 * dt))
  }
  egg.position = add(egg.position, scale(egg.velocity, dt))
  const pilot = winner && world.pilots[winner.id]
  if (!pilot || distance(winner.position, egg.position) > TAKE_RANGE) return

  raid.egg = null
  const missing = TROPHIES.filter((part) => !owns(pilot, part))
  const part = missing[Math.floor(random(world) * missing.length)] ?? null
  if (part) {
    award(pilot, part)
    refit(winner, pilot.fit, ranksOf(pilot))
  } else pilot.money += CONSOLATION
  events.push({ type: 'spoilsTaken', shipId: winner.id, part, money: part ? 0 : CONSOLATION, position: egg.position })
}
