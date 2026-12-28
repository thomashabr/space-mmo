import { WORKSHOP } from '../content/workshop.ts'
import type { ShipSpec } from '../sim/config.ts'
import { FACTORY_FIT, FACTORY_RANKS, MAX_RANK, partsFor, slotOf } from '../sim/parts.ts'
import { specOf } from '../sim/ships.ts'
import type { Fit, PartId, Slot } from '../sim/types.ts'

export type Trait = keyof typeof WORKSHOP.traits

const MEASURES: Record<Trait, (spec: ShipSpec) => number> = {
  armor: ({ shield, hull }) => shield + hull,
  impact: ({ gun }) => gun.damage * gun.bolts,
  reach: ({ gun }) => gun.speed * gun.life,
  cadence: ({ gun }) => 1 / gun.interval,
  speed: ({ boostSpeed }) => boostSpeed,
  agility: ({ yawRate }) => yawRate,
  energy: ({ energyRegen }) => energyRegen,
}

/** Three things that tell the parts of one slot from each other. Paint is only there to be looked at. */
export const TRAITS: Record<Slot, readonly Trait[]> = {
  hull: ['armor', 'speed', 'impact'],
  gun: ['impact', 'reach', 'cadence'],
  engine: ['speed', 'agility', 'energy'],
  coat: [],
}

const measure = (part: PartId, trait: Trait, rank: number): number => {
  const slot = slotOf(part)
  const fit: Fit = { ...FACTORY_FIT, [slot]: part }
  return MEASURES[trait](specOf({ kind: fit.hull, level: 1, fit, ranks: { ...FACTORY_RANKS, [slot]: rank } }))
}

/** How good a part is at something, from 0 to 1 for the best part there is once it is perfect. */
export const shareOf = (part: PartId, trait: Trait, rank = 1): number =>
  measure(part, trait, rank) / Math.max(...partsFor(slotOf(part)).map((other) => measure(other, trait, MAX_RANK)))
