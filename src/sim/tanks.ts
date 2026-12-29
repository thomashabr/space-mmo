import { PLACES } from './atlas.ts'
import { damageShip } from './combat.ts'
import { TANKS } from './config.ts'
import { breakUp, strike } from './flotsam/breaking.ts'
import { addScaled, distance, normalize, sub } from './math.ts'
import { isSealed } from './mounts.ts'
import { wearDown } from './rocks.ts'
import { closestSphere, isPresent, specOf } from './ships.ts'
import { areHostile } from './sides.ts'
import type { Flotsam, World, WorldEvent } from './types.ts'

// Tanks still have something in them. One of them takes everything around it along, and
// the next tanks a moment later.

/** Hurts whoever has fired as well, but never a bystander. Nobody could tell that from an attack. */
function explode(world: World, tank: Flotsam, shipId: number, events: WorldEvent[]): void {
  const { reach, damage, growth, pace } = TANKS
  const center = tank.position
  const power = damage * (1 + PLACES[world.place].danger * growth)
  const shareAt = (gap: number): number => 1 - Math.max(0, gap) / reach
  events.push({ type: 'tankExploded', position: center, radius: reach })

  const culprit = world.ships.find(({ id }) => id === shipId)
  for (const ship of world.ships) {
    if (!isPresent(ship) || isSealed(world, ship) || (culprit && ship !== culprit && !areHostile(culprit, ship))) continue
    const { radius } = specOf(ship)
    const middle = closestSphere(ship, center)
    const share = shareAt(distance(middle, center) - radius)
    if (share <= 0) continue
    damageShip(ship, power * share, addScaled(middle, normalize(sub(center, middle)), radius), ship === culprit ? null : shipId, events)
  }
  for (const other of world.flotsam) {
    const gap = distance(other.position, center) - other.radius
    if (shareAt(gap) <= 0) continue
    if (other.thing !== 'fuel') strike(world, other, power * shareAt(gap), shipId, events)
    else if (!world.fuses.some(({ id }) => id === other.id)) world.fuses.push({ id: other.id, seconds: Math.max(gap, 0) / pace, shipId })
  }
  for (const rock of world.rocks) {
    const gap = distance(rock.position, center) - rock.radius
    if (shareAt(gap) > 0) wearDown(world, rock, power * shareAt(gap), shipId, events)
  }
}

export function stepTanks(world: World, dt: number, events: WorldEvent[]): void {
  for (const fuse of world.fuses) fuse.seconds -= dt
  const burnt = world.fuses.filter(({ seconds }) => seconds <= 0)
  world.fuses = world.fuses.filter(({ seconds }) => seconds > 0)
  for (const { id, shipId } of burnt) {
    const tank = world.flotsam.find((one) => one.id === id)
    if (tank) breakUp(world, tank, shipId, events)
  }
  for (const event of events.slice()) if (event.type === 'flotsamBroken' && event.flotsam.thing === 'fuel') explode(world, event.flotsam, event.shipId, events)
}
