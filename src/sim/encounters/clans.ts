import type { GunSpec, ShipSpec } from '../config.ts'
import type { PirateKind, SystemId } from '../types.ts'

// Every system has pirates of its own. They fly the same two hulls, but no two clans
// fight alike: some come in swarms, others hide behind iron or shields.

export interface Clan {
  /** Who flies together. The stronger the enemy has to be, the later in the list. */
  crews: PirateKind[][]
  /** Multiples of the common hulls. */
  hull: number
  shield: number
  speed: number
  agility: number
  /** What their guns do differently. Damage is a multiple as well. */
  damage: number
  gun: Partial<Omit<GunSpec, 'damage'>>
}

const [V, C] = ['vulture', 'condor'] as const
const COMMON = { hull: 1, shield: 1, speed: 1, agility: 1, damage: 1, gun: {} }

export const CLANS: Record<SystemId, Clan> = {
  /** Scavengers with whatever still flies. */
  jewelbox: { ...COMMON, crews: [[V, V], [V, V, V], [C, V, V]] },
  /** Moths: frail, fast and always too many. */
  campfire: { ...COMMON, crews: [[V, V, V, V], [V, V, V, V, V], [C, V, V, V, V]], hull: 0.6, shield: 0.5, speed: 1.15, agility: 1.2, damage: 0.7 },
  /** Shotguns, so they have to come close. */
  nursery: { ...COMMON, crews: [[V, V], [V, V, V], [C, V, V]], hull: 1.15, damage: 0.6, gun: { bolts: 4, spread: 0.045, interval: 0.6, life: 1.3, speed: 620 } },
  /** Slow, and built out of everything they have wrecked. */
  lighthouse: { ...COMMON, crews: [[C], [C, V], [C, C, V]], hull: 1.45, shield: 0.8, speed: 0.86, agility: 0.85, damage: 1.2 },
  /** They hide behind their shields and never come alone. */
  duet: { ...COMMON, crews: [[V, V], [C, C], [C, C, V, V]], hull: 0.75, shield: 2.4 },
  /** One hard shot with every tick, right through the shield. */
  metronome: { ...COMMON, crews: [[V, V], [V, V, V], [C, V, V]], damage: 3.4, gun: { interval: 1, speed: 1250, life: 1.2, piercing: 0.4, spread: 0.004 } },
  /** Shells that burst. Standing still is a bad idea. */
  maw: { ...COMMON, crews: [[C], [C, V], [C, V, V]], hull: 1.2, damage: 2.4, gun: { interval: 0.85, speed: 420, blast: 26, life: 2.6 } },
  /** Their shots turn after whoever flies away. */
  birdcage: { ...COMMON, crews: [[V, V], [V, V, V], [C, V, V]], speed: 1.08, damage: 0.95, gun: { homing: 0.9, speed: 420, interval: 0.3, life: 2.6 } },
  /** Piranhas. */
  aquarium: { ...COMMON, crews: [[V, V, V, V], [V, V, V, V, V, V], [C, V, V, V, V, V]], hull: 0.5, shield: 0.4, speed: 1.2, agility: 1.35, damage: 0.6 },
  /** No shield, a lot of iron and always in a hurry. */
  chinashop: { ...COMMON, crews: [[C], [C, C], [C, C, V]], hull: 1.7, shield: 0, speed: 1.25, damage: 1.25, gun: { interval: 0.34, blast: 14 } },
}

export function applyClan(base: ShipSpec, { hull, shield, speed, agility, damage, gun }: Clan): ShipSpec {
  return {
    ...base,
    hull: base.hull * hull,
    shield: base.shield * shield,
    cruiseSpeed: base.cruiseSpeed * speed,
    maxSpeed: base.maxSpeed * speed,
    boostSpeed: base.boostSpeed * speed,
    pitchRate: base.pitchRate * agility,
    yawRate: base.yawRate * agility,
    gun: { ...base.gun, ...gun, damage: base.gun.damage * damage },
  }
}

/** The crew for a fight that should be this hard, 0..1. */
export const crewOf = (system: SystemId, strength: number): PirateKind[] => {
  const { crews } = CLANS[system]
  return crews[Math.min(crews.length - 1, Math.floor(strength * crews.length))]
}
