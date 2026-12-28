import type { Faction, ProjectileState, ShipState } from './types.ts'

// Who shoots at whom. Pirates are after everybody. The factions are at war with each
// other. The Flock stays out of it and only turns against a pilot who has attacked one
// of its ships.

/** What somebody has to know about another ship to tell friend from foe. */
export type Party = Pick<ShipState, 'team' | 'faction' | 'wanted'>

export function areHostile(a: Party, b: Party): boolean {
  if (a.team === 'pirate' || b.team === 'pirate') return a.team !== b.team
  if (a.faction && b.faction) return a.faction !== b.faction
  return (a.team === 'flock') !== (b.team === 'flock') && (a.wanted > 0 || b.wanted > 0)
}

/** Whether pilots of a faction have to fear a ship or a shot wherever they meet it. Lamps, engines and shots burn in a different color then. */
export const isEnemyOf = (viewer: Faction | null, { team, faction }: Pick<ShipState, 'team' | 'faction'>): boolean =>
  team === 'pirate' || (viewer !== null && faction !== null && faction !== viewer)

/** Whoever has fired a shot, as far as anybody can tell from the shot. */
export const shooterOf = ({ team, faction }: Pick<ProjectileState, 'team' | 'faction'>, wanted = 0): Party => ({ team, faction, wanted })

/**
 * Whether a shot does anything to a ship. The Flock never hits a pilot it has no quarrel
 * with, and friends let each other's shots pass. Only pilots can rob a trader, and have
 * to live with the consequences.
 */
export const canHurt = (shot: Pick<ProjectileState, 'team' | 'faction'>, ship: Party): boolean =>
  (shot.team === 'player' && ship.team === 'flock') || areHostile(shooterOf(shot), ship)
