import { levelOf } from './pilot.ts'
import { specOf } from './ships.ts'
import type { PilotState, ShipState, WorldEvent } from './types.ts'

export function giveXp(ship: ShipState, pilot: PilotState, amount: number, events: WorldEvent[]): void {
  pilot.xp += amount
  const { level } = levelOf(pilot.xp)
  if (level === ship.level) return
  ship.level = level
  // A new level patches the ship up. It arrives in the middle of fights, where it feels like a second wind.
  const { hull, shield } = specOf(ship)
  ship.hull = hull
  ship.shield = shield
  events.push({ type: 'levelUp', shipId: ship.id, level })
}
