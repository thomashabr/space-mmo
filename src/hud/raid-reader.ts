import { RAID } from '../sim/config.ts'
import { clamp } from '../sim/math.ts'
import { warningFor } from '../sim/raid-warnings.ts'
import { specOf } from '../sim/ships.ts'
import type { RaidStage, ShipState, World } from '../sim/types.ts'
import type { RaidInfo } from './frame.ts'

/** The last feather gets a moment to go out before the emblem disappears. */
const AFTERGLOW_SECONDS = 2.5
/** Before he rises, his feathers catch fire one after another. */
const REKINDLING_SECONDS = 2.4

const PHASES: Record<Exclude<RaidStage, 'asleep'>, number> = { waking: 0, feathers: 0, opening: 1, heart: 1, falling: 2, ashes: 2, phoenix: 2, won: 3 }

const hullOf = (ship: ShipState | undefined): number => (ship ? ship.hull / specOf(ship).hull : 0)

/** Condition of the Firebird. Null while he sleeps, because nobody knows him yet. */
export function readRaid(world: World, me: ShipState): RaidInfo | null {
  const { raid } = world
  if (!raid || raid.stage === 'asleep' || (raid.stage === 'won' && raid.age > AFTERGLOW_SECONDS)) return null
  const partOf = (id: number | null) => world.ships.find((ship) => ship.id === id && ship.alive)
  const rekindled = raid.stage === 'ashes' ? clamp(1 - (RAID.ashesSeconds - raid.age) / REKINDLING_SECONDS, 0, 1) : 0
  return {
    level: raid.level,
    phase: PHASES[raid.stage],
    eyes: raid.feathers.map((id) => {
      const eye = partOf(id)
      return { hull: hullOf(eye), targeted: eye !== undefined && eye.id === me.targetId }
    }),
    furnace: raid.stage === 'opening' || raid.stage === 'heart' ? hullOf(partOf(raid.furnaceId)) : null,
    reborn: raid.stage === 'phoenix' ? hullOf(partOf(raid.phoenixId)) : rekindled,
    warning: warningFor(world, me),
  }
}
