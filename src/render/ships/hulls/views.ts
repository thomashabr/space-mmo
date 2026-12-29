import { Vector3 } from 'three'
import type { HullId } from '../../../sim/types.ts'

/** How a pilot sees their own ship. */
export interface HullView {
  /** Where the camera hangs, in meters along the axes of the look: to the right, above and behind the ship. */
  outside: Vector3
  /** Eye of the captain on the bridge, in the axes of the ship. */
  bridge: Vector3
  /** Radius of the free space the HUD leaves around it, in meters. */
  girth: number
  /** Half the length of the ship, or half its height if it flies standing up. The city makes room for it. */
  reach: number
  /** Free height above and below its middle while it turns at the berth, in multiples of the reach. */
  rise: number
}

export const HULL_VIEWS: Record<HullId, HullView> = {
  ironclad: { outside: new Vector3(0, 11.4, 52), bridge: new Vector3(0, 5.2, 2.6), girth: 13, reach: 19, rise: 0.62 },
  saturn: { outside: new Vector3(0, 11, 66), bridge: new Vector3(0, 0, -16.4), girth: 17, reach: 20, rise: 1 },
  /** So tall that the only way to see past it is over its shoulder. */
  obelisk: { outside: new Vector3(13, 9, 66), bridge: new Vector3(0, 13.4, -3.4), girth: 19, reach: 23, rise: 1.3 },
  kraken: { outside: new Vector3(0, 16, 78), bridge: new Vector3(0, 14.6, 1.5), girth: 19, reach: 25, rise: 0.72 },
}
