import type { EncounterKind, SystemId } from '../types.ts'

/** How often something turns up, compared to everything else in the same system. */
type Table = Partial<Record<EncounterKind, number>>

/** What makes a system feel like itself while one crosses it. */
export const TABLES: Record<SystemId, Table> = {
  jewelbox: { convoy: 4, drift: 3, vein: 3, ambush: 2, mayday: 2, cache: 2, captain: 1 },
  campfire: { ambush: 4, mayday: 3, cache: 3, vein: 2, convoy: 2, trap: 2, captain: 1, skirmish: 1 },
  nursery: { vein: 5, ambush: 3, drift: 2, cache: 2, captain: 1, skirmish: 2 },
  lighthouse: { cache: 5, trap: 3, drift: 3, mayday: 2, freighter: 1, captain: 1, skirmish: 2 },
  duet: { captain: 2, skirmish: 3, convoy: 2, drift: 2, ambush: 3, cache: 2 },
  metronome: { skirmish: 3, ambush: 3, cache: 3, freighter: 1, vein: 2, captain: 2 },
  maw: { cache: 4, trap: 4, ambush: 3, captain: 2, drift: 1 },
  birdcage: { drift: 5, ambush: 3, vein: 2, captain: 2, mayday: 2, cache: 2 },
  aquarium: { drift: 5, vein: 3, ambush: 4, convoy: 2, trap: 1, captain: 1 },
  chinashop: { captain: 3, ambush: 3, vein: 3, cache: 2, freighter: 2, trap: 2 },
}

/** Nobody has to fear these. Pilots who are still learning only meet such things. */
export const FRIENDLY: ReadonlySet<EncounterKind> = new Set(['convoy', 'drift', 'vein'])
/** They do not wait until somebody stops. */
export const GRABBING: ReadonlySet<EncounterKind> = new Set(['ambush', 'captain'])
/** These come to the pilot. Everything else has to be found. */
export const VISITING: ReadonlySet<EncounterKind> = new Set(['ambush', 'captain', 'convoy', 'mayday', 'skirmish'])
