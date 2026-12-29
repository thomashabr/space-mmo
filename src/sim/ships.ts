import { GROWTH_PER_LEVEL, type ShipSpec, SHIPS } from './config.ts'
import { addScaled, distance, FORWARD, lookRotation, normalize, rotate, scale, UP, type Vec3, vec3 } from './math.ts'
import { applyFit, FACTORY_RANKS } from './parts.ts'
import { applyClan, CLANS } from './encounters/clans.ts'
import type { Faction, Fit, Mount, Ranks, ShipKind, ShipState, SystemId, Team, World } from './types.ts'

type Design = Pick<ShipState, 'kind' | 'level'> & Partial<Pick<ShipState, 'fit' | 'ranks' | 'clan'>>

const fitted = new Map<string, ShipSpec>()
/** Everybody else, by kind and level. A battle asks for them thousands of times per second. */
const standard: Partial<Record<ShipKind, ShipSpec[]>> = {}
const raiders: Partial<Record<SystemId, Partial<Record<ShipKind, ShipSpec[]>>>> = {}

function grow(base: ShipSpec, level: number): ShipSpec {
  const growth = 1 + (level - 1) * GROWTH_PER_LEVEL
  return {
    ...base,
    shield: base.shield * growth,
    hull: base.hull * growth,
    gun: { ...base.gun, damage: base.gun.damage * growth, discharge: base.gun.discharge && { ...base.gun.discharge, damage: base.gun.discharge.damage * growth } },
    missile: base.missile && { ...base.missile, damage: base.missile.damage * growth },
  }
}

/** What this very ship can do. Higher levels are tougher and hit harder, how it flies depends on its parts. */
export function specOf({ kind, level, fit, ranks, clan }: Design): ShipSpec {
  if (clan) return (((raiders[clan] ??= {})[kind] ??= [])[level] ??= grow(applyClan(SHIPS[kind], CLANS[clan]), level))
  if (!fit) return ((standard[kind] ??= [])[level] ??= grow(SHIPS[kind], level))
  const own = ranks ?? FACTORY_RANKS
  const key = `${kind} ${own.hull} ${level} ${fit.gun} ${own.gun} ${fit.engine} ${own.engine}`
  let spec = fitted.get(key)
  if (!spec) fitted.set(key, (spec = grow(applyFit(SHIPS[kind], fit, own), level)))
  return spec
}

/** Meters from the middle of a ship to its farthest end. */
export function reachOf(ship: Design): number {
  const { radius, stretch } = specOf(ship)
  return radius + stretch
}

interface NewShip {
  kind: ShipKind
  team: Team
  faction?: Faction | null
  clan?: SystemId | null
  level: number
  position: Vec3
  heading: Vec3
  fit?: Fit | null
  ranks?: Ranks | null
  mount?: Mount
}

export function createShip(id: number, { kind, team, faction = null, clan = null, level, position, heading, fit = null, ranks = null, mount }: NewShip): ShipState {
  const spec = specOf({ kind, level, fit, ranks, clan })
  const orientation = lookRotation(heading)
  return {
    id,
    kind,
    team,
    faction,
    clan,
    level,
    fit,
    ranks,
    position,
    velocity: scale(normalize(heading), spec.cruiseSpeed),
    orientation,
    angularVelocity: vec3(),
    lastPosition: position,
    lastOrientation: orientation,
    shield: spec.shield,
    hull: spec.hull,
    energy: spec.energy,
    secondsSinceDamage: 60,
    secondsSinceEnergyUse: 60,
    boosting: false,
    boostExhausted: false,
    gunCooldown: 0,
    nextGun: 0,
    sight: null,
    missiles: spec.missile?.capacity ?? 0,
    missileReload: spec.missile?.reload ?? 0,
    missileTriggerHeld: false,
    targetId: null,
    lock: 0,
    depositId: null,
    beam: null,
    drilled: 0,
    jump: null,
    rush: null,
    warp: null,
    heat: 0,
    offence: 0,
    wanted: 0,
    mount: mount ?? null,
    alive: true,
    respawnIn: 0,
  }
}

/** Mounts parts in the hangar, where the ship is made ready for the next flight as well. */
export function refit(ship: ShipState, fit: Fit, ranks: Ranks): void {
  Object.assign(ship, { kind: fit.hull, fit, ranks })
  const { shield, hull, energy, missile } = specOf(ship)
  Object.assign(ship, { shield, hull, energy, missiles: missile?.capacity ?? 0 })
}

export function addShip(world: World, ship: NewShip): ShipState {
  const created = createShip(world.nextId++, ship)
  world.ships.push(created)
  return created
}

/** A ship under way is between places: nobody can see it, hit it or bump into it. */
export const isPresent = (ship: ShipState): boolean => ship.alive && !ship.warp && ship.jump?.phase !== 'under way' && (!ship.rush || ship.rush.phase === 'charge')

/** Middles of the spheres that stand for a hull. All of them have the radius of the ship. */
export function spheresOf(ship: ShipState): Vec3[] {
  const { radius, stretch, upright } = specOf(ship)
  if (stretch === 0) return [ship.position]
  const along = rotate(ship.orientation, upright ? UP : FORWARD)
  const gaps = Math.ceil((stretch * 2) / (radius * 1.2))
  return Array.from({ length: gaps + 1 }, (_, i) => addScaled(ship.position, along, stretch * ((i / gaps) * 2 - 1)))
}

/** The sphere of a hull that is closest to a point. */
export function closestSphere(ship: ShipState, point: Vec3): Vec3 {
  let best = ship.position
  for (const middle of spheresOf(ship)) if (distance(middle, point) < distance(best, point)) best = middle
  return best
}
