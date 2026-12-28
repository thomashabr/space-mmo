import { DROPS } from './config.ts'
import { giveXp } from './experience.ts'
import { addScaled, distance, lengthOf, normalize, scale, sub, type Vec3 } from './math.ts'
import { canCarry, isRelic, isSalvage } from './pilot.ts'
import { randomBetween, randomDirection } from './random.ts'
import { isPresent, specOf } from './ships.ts'
import type { Drop, Loot, ShipState, World, WorldEvent } from './types.ts'

// Whatever floats around until somebody picks it up. Carats and experience belong to
// whoever has earned them and get there by themselves. Materials are for everybody,
// but somebody has to fly past them.

const XP_PER_PIECE = 3

/** Something that has just broken. */
export interface Wreck {
  position: Vec3
  velocity: Vec3
  radius: number
}

export function dropItem(world: World, item: Loot, position: Vec3, velocity: Vec3, amount = 1, ownerId: number | null = null): void {
  world.drops.push({ id: world.nextId++, item, amount, ownerId, age: 0, position, lastPosition: position, velocity })
}

/** Throws an amount out of a wreck, split into whole pieces that add up to it. */
export function scatter(world: World, item: Loot, amount: number, pieces: number, { position, velocity, radius }: Wreck, ownerId: number | null = null): void {
  for (let i = 0; i < pieces; i++) {
    const share = Math.floor((amount * (i + 1)) / pieces) - Math.floor((amount * i) / pieces)
    if (share === 0) continue
    const outward = randomDirection(world)
    const push = randomBetween(world, 0.5, 1) * (40 + radius * 1.4)
    dropItem(world, item, addScaled(position, outward, radius * 0.4), addScaled(scale(velocity, 0.4), outward, push), share, ownerId)
  }
}

/** Whoever gets a drop: its owner, or the nearest pilot in reach who has room for it. */
function takerOf(world: World, drop: Drop, pilots: readonly ShipState[]): ShipState | undefined {
  if (drop.ownerId !== null) return pilots.find(({ id }) => id === drop.ownerId)
  let nearest = isRelic(drop.item) ? DROPS.relicPullRange : DROPS.pullRange
  let taker: ShipState | undefined
  for (const ship of pilots) {
    const range = distance(ship.position, drop.position)
    if (range > nearest || !canCarry(world.pilots[ship.id], drop.item)) continue
    nearest = range
    taker = ship
  }
  return taker
}

/** Always faster than the ship itself, otherwise a pilot in a hurry would leave everything behind. */
function pullTowards(ship: ShipState, drop: Drop, dt: number): void {
  const way = sub(ship.position, drop.position)
  const range = lengthOf(way)
  // What has an owner hurries all the more the farther it has to go. Everything else is caught by a field that gets stronger.
  const eager = drop.ownerId === null ? Math.max(0, DROPS.pullRange - range) * 0.7 : range * 1.1
  const wanted = scale(normalize(way), 160 + lengthOf(ship.velocity) + eager)
  drop.velocity = addScaled(drop.velocity, sub(wanted, drop.velocity), 1 - Math.exp(-4 * dt))
}

function take(world: World, ship: ShipState, { item, amount, position }: Drop, events: WorldEvent[]): void {
  const pilot = world.pilots[ship.id]
  if (item === 'xp') giveXp(ship, pilot, amount, events)
  else if (item === 'carats') pilot.money += amount
  else if (isSalvage(item)) pilot.stock[item] += amount
  else {
    pilot.cargo[item] += amount
    giveXp(ship, pilot, XP_PER_PIECE * amount, events)
  }
  events.push({ type: 'collected', shipId: ship.id, item, amount, position })
}

export function stepDrops(world: World, dt: number, events: WorldEvent[]): void {
  const pilots = world.ships.filter((ship) => isPresent(ship) && world.pilots[ship.id])
  world.drops = world.drops.filter((drop) => {
    drop.age += dt
    drop.lastPosition = drop.position
    drop.velocity = scale(drop.velocity, Math.exp(-0.9 * dt))
    drop.position = addScaled(drop.position, drop.velocity, dt)
    if (drop.age < DROPS.restSeconds) return true
    const taker = takerOf(world, drop, pilots)
    if (!taker) return drop.age < DROPS.lifeSeconds || drop.ownerId !== null || isRelic(drop.item)
    if (distance(taker.position, drop.position) < DROPS.collectRange + specOf(taker).radius) {
      take(world, taker, drop, events)
      return false
    }
    pullTowards(taker, drop, dt)
    return true
  })
}

/** Whoever leaves a place still gets everything that was already on its way to them. */
export function settleDrops(world: World, events: WorldEvent[]): void {
  for (const drop of world.drops) {
    const owner = world.ships.find(({ id }) => id === drop.ownerId)
    if (owner && world.pilots[owner.id]) take(world, owner, drop, events)
  }
  world.drops = []
}
