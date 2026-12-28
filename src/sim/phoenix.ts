import { PLACES } from './atlas.ts'
import { damageShip } from './combat.ts'
import { DASH, EMBERS } from './config.ts'
import { thinkFighter } from './fighters.ts'
import { idleInput, steerTowards } from './flight.ts'
import { add, addScaled, distance, lookRotation, normalize, scale, segmentSphereEntry, slerp, sub } from './math.ts'
import { pilotsIn, ticks } from './raid.ts'
import { randomBetween, randomDirection } from './random.ts'
import { addShip, specOf } from './ships.ts'
import type { Solid } from './solids.ts'
import { nearestPlayer } from './targeting.ts'
import type { FighterBrain, PilotInput, RaidAttack, RaidState, ShipState, World, WorldEvent } from './types.ts'

// The Firebird after his rebirth: small, fast and always on fire. He fights like any
// other pilot, except that now and then he turns into an arrow.

type Dash = Extract<RaidAttack, { type: 'dash' }>

const DASH_OVER = DASH.aimSeconds + DASH.flySeconds
/** An ember this close to him has arrived. */
const EMBER_REACH = 16
/** What a hit by the whole bird does to the course of a ship. */
const SHOVE = 130

const isDarting = ({ age, stunnedAt }: Dash): boolean => stunnedAt === null && age >= DASH.aimSeconds && age < DASH_OVER

export function thinkPhoenix(
  world: World,
  ship: ShipState,
  brain: FighterBrain,
  solids: readonly Solid[],
  dt: number,
  events: WorldEvent[],
): PilotInput {
  const attack = world.raid?.attack
  if (attack?.type !== 'dash') return thinkFighter(world, ship, brain, solids, dt, events)
  const aim = attack.age < DASH.aimSeconds ? steerTowards(ship, attack.course, 5) : {}
  return { ...idleInput(), ...aim, throttle: -1 }
}

/** Moves him along the straight part of a dash. Says whether there is one. */
export function dart(world: World, ship: ShipState, dt: number): boolean {
  const attack = world.raid?.attack
  if (attack?.type !== 'dash' || !isDarting(attack)) return false
  ship.orientation = slerp(ship.orientation, lookRotation(attack.course), 1 - Math.exp(-14 * dt))
  ship.velocity = scale(attack.course, DASH.speed)
  ship.position = addScaled(ship.position, ship.velocity, dt)
  return true
}

/** Says whether the attack goes on. */
export function stepDash(world: World, raid: RaidState, dash: Dash, growth: number, dt: number, events: WorldEvent[]): boolean {
  const phoenix = world.ships.find((ship) => ship.id === raid.phoenixId && ship.alive)
  if (!phoenix) return false
  if (dash.age < DASH.aimSeconds - DASH.lockSeconds) {
    const prey = nearestPlayer(world, phoenix.position)
    if (!prey) return false
    const seconds = DASH.aimSeconds - dash.age + distance(prey.position, phoenix.position) / DASH.speed
    dash.course = normalize(sub(addScaled(prey.position, prey.velocity, seconds * 0.85), phoenix.position))
  }
  if (dash.age >= DASH.aimSeconds && dash.age - dt < DASH.aimSeconds) events.push({ type: 'dashStarted', shipId: phoenix.id, position: phoenix.position })
  if (isDarting(dash)) {
    const last = raid.flames.at(-1)
    if (!last || distance(last.position, phoenix.position) > DASH.flameGap) raid.flames.push({ position: phoenix.position, radius: DASH.flameRadius, age: 0 })
    strike(world, dash, phoenix, growth, events)
    // Lured into something hard he hurts himself and needs a while to recover.
    if (events.some((event) => event.type === 'collision' && event.shipId === phoenix.id)) {
      dash.stunnedAt = dash.age
      phoenix.velocity = scale(phoenix.velocity, 0.1)
      damageShip(phoenix, specOf(phoenix).hull * DASH.stunDamage, phoenix.position, null, events)
    }
  }
  return dash.age < (dash.stunnedAt === null ? DASH_OVER + DASH.restSeconds : dash.stunnedAt + DASH.stunSeconds)
}

function strike(world: World, dash: Dash, phoenix: ShipState, growth: number, events: WorldEvent[]): void {
  if (dash.hasHit) return
  for (const ship of pilotsIn(world)) {
    if (segmentSphereEntry(phoenix.lastPosition, phoenix.position, ship.position, DASH.reach + specOf(ship).radius) === null) continue
    dash.hasHit = true
    ship.velocity = addScaled(ship.velocity, dash.course, SHOVE)
    damageShip(ship, DASH.damage * growth, phoenix.position, phoenix.id, events)
  }
}

export function stepFlames(world: World, raid: RaidState, growth: number, dt: number, events: WorldEvent[]): void {
  if (raid.flames.length === 0) return
  for (const flame of raid.flames) flame.age += dt
  raid.flames = raid.flames.filter((flame) => flame.age < DASH.flameSeconds)
  if (!ticks(world.time, dt, DASH.pulse)) return
  for (const ship of pilotsIn(world)) {
    const { radius } = specOf(ship)
    if (raid.flames.some((flame) => distance(flame.position, ship.position) < flame.radius + radius)) damageShip(ship, DASH.flameDamage * growth, ship.position, null, events)
  }
}

export function thinkEmber(world: World, ember: ShipState): PilotInput {
  const phoenix = world.ships.find((ship) => ship.id === world.raid?.phoenixId)
  return phoenix ? { ...idleInput(), ...steerTowards(ember, sub(phoenix.position, ember.position), 3), throttle: 0.4 } : idleInput()
}

/** Sparks rise from the ashes and fly back to him. Whoever shoots them on the way keeps him weak. */
export function stepEmbers(world: World, raid: RaidState, dt: number, events: WorldEvent[]): void {
  const phoenix = world.ships.find((ship) => ship.id === raid.phoenixId && ship.alive)
  if (!phoenix || raid.lost) return
  const { first, interval, waves } = EMBERS
  if (raid.age < first + interval * waves && ticks(raid.age - first + interval, dt, interval)) {
    const nest = PLACES[world.place].lair?.position ?? raid.position
    for (let i = 0; i < EMBERS.count; i++) {
      const position = add(nest, scale(randomDirection(world), randomBetween(world, ...EMBERS.distance)))
      addShip(world, { kind: 'ember', team: 'pirate', level: raid.level, position, heading: sub(phoenix.position, position) })
    }
  }
  const { hull, radius } = specOf(phoenix)
  for (const ember of world.ships) {
    if (ember.kind !== 'ember' || !ember.alive || distance(ember.position, phoenix.position) > radius + EMBER_REACH) continue
    ember.alive = false
    phoenix.hull = Math.min(hull, phoenix.hull + hull * EMBERS.healing)
    events.push({ type: 'emberEaten', position: ember.position })
  }
}
