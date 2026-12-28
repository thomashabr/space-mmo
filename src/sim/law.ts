import { LAW } from './config.ts'
import { specOf } from './ships.ts'
import type { ShipState, World, WorldEvent } from './types.ts'

// A stray shot in the heat of a fight is forgiven. Whoever keeps shooting at the
// Flock is hunted for a while and finds no buyer for anything.

/** Damage the guns of a ship do in a second of steady fire. */
function firepowerOf(ship: ShipState): number {
  const { gun } = specOf(ship)
  return (gun.damage * gun.bolts) / gun.interval
}

export function stepLaw(world: World, dt: number, events: WorldEvent[]): void {
  const pilots = world.ships.filter((ship) => ship.team === 'player')
  const hits = events.filter((event) => event.type === 'shipHit')
  for (const { attackerId, shipId, damage } of hits) {
    const attacker = pilots.find((ship) => ship.id === attackerId)
    if (attacker && world.ships.some((ship) => ship.id === shipId && ship.team === 'flock')) judge(world, attacker, shipId, damage, events)
  }
  for (const pilot of pilots) {
    pilot.offence = Math.max(0, pilot.offence - LAW.forgiveness * dt)
    if (pilot.wanted === 0) continue
    pilot.wanted = Math.max(0, pilot.wanted - dt)
    if (pilot.wanted === 0) events.push({ type: 'flockAppeased', shipId: pilot.id })
  }
}

function judge(world: World, attacker: ShipState, victimId: number, damage: number, events: WorldEvent[]): void {
  if (attacker.wanted > 0) {
    // Fighting back against a patrol does not make it worse, robbing another trader does.
    if (world.errands[victimId]) attacker.wanted = LAW.wantedSeconds
    return
  }
  attacker.offence += damage / firepowerOf(attacker)
  if (attacker.offence < LAW.tolerance) {
    events.push({ type: 'flockHit', shipId: victimId, attackerId: attacker.id })
    return
  }
  attacker.offence = 0
  attacker.wanted = LAW.wantedSeconds
  events.push({ type: 'flockAngered', shipId: attacker.id })
}
