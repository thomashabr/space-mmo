import { MINING } from './config.ts'
import { dropItem } from './drops.ts'
import { piecesLeft, surfaceTowards } from './fields.ts'
import { addScaled, angleBetween, distance, dot, lengthOf, normalize, scale, sub } from './math.ts'
import { randomDirection } from './random.ts'
import { breakRock } from './rocks.ts'
import { aimOf, eyeOf, findShip } from './targeting.ts'
import type { PilotInput, Rock, ShipState, World, WorldEvent } from './types.ts'

/** The deposit the pilot is looking at, unless an enemy is close enough to need the guns. */
function findDeposit(world: World, ship: ShipState): Rock | null {
  const target = findShip(world, ship.targetId)
  if (target && distance(target.position, ship.position) < MINING.enemyRange) return null
  const aim = aimOf(ship)
  const eye = eyeOf(ship)
  let best: Rock | null = null
  let nearest = Infinity
  for (const rock of world.rocks) {
    if (!rock.ore) continue
    const range = distance(rock.position, ship.position) - rock.radius
    if (range > MINING.range || range > nearest) continue
    const offset = sub(rock.position, eye)
    const width = Math.asin(Math.min(1, rock.radius / Math.max(lengthOf(offset), 1)))
    if (angleBetween(aim, offset) > width + MINING.tolerance || piecesLeft(world, rock) <= 0) continue
    // The camera follows at a distance, so there may be something between it and the ship.
    if (dot(sub(rock.position, ship.position), aim) < 0) continue
    best = rock
    nearest = range
  }
  return best
}

/** Runs the beam instead of the guns. Says whether the trigger is taken. */
export function stepMining(world: World, ship: ShipState, input: PilotInput, dt: number, events: WorldEvent[]): boolean {
  const deposit = world.pilots[ship.id] && !ship.jump ? findDeposit(world, ship) : null
  if (deposit?.id !== ship.depositId) ship.drilled = 0
  ship.depositId = deposit?.id ?? null
  ship.beam = null
  if (!deposit?.ore || !input.fire) return false

  const point = surfaceTowards(deposit, ship.position)
  ship.beam = point
  ship.drilled += dt / MINING.secondsPerPiece
  if (ship.drilled < 1) return true
  ship.drilled = 0
  world.mined[deposit.id] = (world.mined[deposit.id] ?? 0) + 1
  const outward = normalize(sub(point, deposit.position))
  dropItem(world, deposit.ore, addScaled(point, outward, 3), addScaled(scale(outward, 38), randomDirection(world), 22))
  events.push({ type: 'pieceMined', shipId: ship.id, item: deposit.ore, position: point })
  // Nothing holds an empty deposit together.
  if (piecesLeft(world, deposit) <= 0) breakRock(world, deposit, ship.id, events)
  return true
}
