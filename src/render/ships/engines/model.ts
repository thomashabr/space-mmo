import type { FlameStyle } from '../../effects/plume.ts'
import type { HullBox } from '../hulls/fittings.ts'

/** One kind of engine: the part that sticks out of the hull and turns with the stick. Every hull brings it to the size of its own seats. */
export interface EngineModel {
  /** Built around the Z axis, looking back along +Z. */
  build(engine: HullBox): void
  /** Position on the axis where it turns in its seat. */
  joint: number
  /** Radius of the seat it was drawn for, in meters. */
  girth: number
  /** Radians it turns when the ship turns as fast as it can. */
  swing: number
  /** Where the flames start. */
  mouths: readonly { x: number; y: number; z: number; radius: number }[]
  flame: FlameStyle
}
