import { DASH, NOVA } from './config.ts'
import { addScaled, dot, lengthOf, sub, type Vec3 } from './math.ts'
import { CAGE_CLOSED, cageAt, nearestShade, shelterFor } from './raid-attacks.ts'
import { heartOf } from './raid.ts'
import { specOf } from './ships.ts'
import { nearestPlayer } from './targeting.ts'
import type { RaidState, ShipState, World } from './types.ts'

// What the Firebird is about to do to one particular pilot, so that the HUD can say it in time.

export type Peril =
  /** The flash is coming and nothing stands in its way. */
  | 'nova'
  /** The flash is coming, but the ship is behind a piece of the gate. */
  | 'shaded'
  | 'cage'
  | 'dash'
  | 'rings'
  | 'embers'
  /** He has hurt himself and cannot defend himself for a while. */
  | 'stunned'

export interface Warning {
  peril: Peril
  /** Share of the time that is left, null when nothing is counting down. */
  left: number | null
}

function novaWarning(raid: RaidState, age: number, ship: ShipState): Warning | null {
  if (age >= NOVA.chargeSeconds) return null
  return { peril: shelterFor(raid, ship.position) === null ? 'nova' : 'shaded', left: 1 - age / NOVA.chargeSeconds }
}

function cageWarning(raid: RaidState, course: Vec3, age: number, ship: ShipState): Warning | null {
  if (age >= CAGE_CLOSED) return null
  const offset = sub(ship.position, heartOf(raid))
  const along = dot(offset, course)
  const aside = lengthOf(addScaled(offset, course, -along))
  const isInside = along > 0 && aside < cageAt(age).radius + specOf(ship).radius
  return isInside ? { peril: 'cage', left: 1 - age / CAGE_CLOSED } : null
}

function dashWarning(world: World, raid: RaidState, age: number, stunnedAt: number | null, ship: ShipState): Warning | null {
  if (stunnedAt !== null) return { peril: 'stunned', left: 1 - (age - stunnedAt) / DASH.stunSeconds }
  const isMeant = nearestPlayer(world, raid.position)?.id === ship.id
  return isMeant && age < DASH.aimSeconds ? { peril: 'dash', left: 1 - age / DASH.aimSeconds } : null
}

function attackWarning(world: World, raid: RaidState, ship: ShipState): Warning | null {
  const { attack } = raid
  switch (attack?.type) {
    case 'nova':
      return novaWarning(raid, attack.age, ship)
    case 'cage':
      return cageWarning(raid, attack.course, attack.age, ship)
    case 'dash':
      return dashWarning(world, raid, attack.age, attack.stunnedAt, ship)
    default:
      return null
  }
}

/** The most urgent thing first. Null when there is nothing to do but shoot. */
export function warningFor(world: World, ship: ShipState): Warning | null {
  const { raid } = world
  if (!raid || raid.lost) return null
  const attack = attackWarning(world, raid, ship)
  if (attack) return attack
  const isRingComing = raid.rings.some((ring) => ring.targetId === ship.id && !ring.spent && dot(sub(ship.position, ring.position), ring.velocity) > 0)
  if (isRingComing) return { peril: 'rings', left: null }
  return world.ships.some(({ kind, alive }) => kind === 'ember' && alive) ? { peril: 'embers', left: null } : null
}

/** Where to hide from the flash. Null when there is none, or when the ship is already safe. */
export function refugeFor(world: World, ship: ShipState): Vec3 | null {
  const { raid } = world
  return raid && warningFor(world, ship)?.peril === 'nova' ? nearestShade(raid, ship.position) : null
}
