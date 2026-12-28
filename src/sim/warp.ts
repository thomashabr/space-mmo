import { WARP } from './config.ts'
import { addScaled, clamp, scale, vec3 } from './math.ts'
import { specOf } from './ships.ts'
import { noseOf } from './targeting.ts'
import type { ShipState, Warp, WorldEvent } from './types.ts'

// Traders, patrols and raiders come from elsewhere. A player only sees the last
// moment of their journey, or the first one.

/** The ship comes out at the point where it is now. `delay` lets a squad arrive one after another. */
export function warpIn(ship: ShipState, delay = 0): void {
  ship.warp = { way: 'in', age: -delay, spot: ship.position }
  ship.position = ship.lastPosition = addScaled(ship.position, noseOf(ship), -WARP.run)
}

export function warpOut(ship: ShipState, events: WorldEvent[]): void {
  ship.warp = { way: 'out', age: 0, spot: ship.position }
  events.push({ type: 'warped', way: 'out', shipId: ship.id, position: ship.position, course: noseOf(ship) })
}

export function stepWarp(ship: ShipState, warp: Warp, dt: number, events: WorldEvent[]): void {
  const nose = noseOf(ship)
  const cruise = scale(nose, specOf(ship).cruiseSpeed)
  warp.age += dt
  ship.velocity = cruise
  ship.angularVelocity = vec3()
  if (warp.way === 'out') {
    const gone = clamp(warp.age / WARP.outSeconds, 0, 1)
    ship.position = addScaled(addScaled(warp.spot, cruise, warp.age), nose, WARP.run * gone ** 4)
    // Nobody has destroyed it, so it leaves without a word.
    if (gone === 1) ship.alive = false
    return
  }
  const left = 1 - clamp(warp.age / WARP.inSeconds, 0, 1)
  ship.position = addScaled(warp.spot, nose, -WARP.run * left ** 3)
  if (left > 0) return
  ship.warp = null
  events.push({ type: 'warped', way: 'in', shipId: ship.id, position: ship.position, course: nose })
}
