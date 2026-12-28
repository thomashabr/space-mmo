import { SYSTEM_IDS } from '../sim/atlas.ts'
import type { Faction, PilotState, SystemId } from '../sim/types.ts'
import { type Front, frontAt, hasWon, ownerOf } from '../sim/war.ts'

/** The war as it looks to somebody who has chosen a side. */
export interface Realm {
  side: Faction
  owners: Record<SystemId, Faction | null>
  /** Where the fleets are fighting. */
  front: Front
  /** Whether that battle still has something to offer. */
  isOpen: boolean
}

/** Null for those who stay out of it. */
export function readRealm(pilot: PilotState, now: number): Realm | null {
  if (!pilot.faction) return null
  const owners = Object.fromEntries(SYSTEM_IDS.map((id) => [id, ownerOf(id, now, pilot.battles)])) as Realm['owners']
  const front = frontAt(now)
  return { side: pilot.faction, owners, front, isOpen: !hasWon(pilot, front) }
}
