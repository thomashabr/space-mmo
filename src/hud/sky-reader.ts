import { CLANS, ENCOUNTER_TEXTS } from '../content/encounters.ts'
import { PLACE_TEXTS, PLANET_NAMES } from '../content/galaxy.ts'
import { formatSystemDistance } from '../content/strings.ts'
import { PLACES, systemOf } from '../sim/atlas.ts'
import { RUSH } from '../sim/config.ts'
import { clamp, type Vec3 } from '../sim/math.ts'
import { bodiesAround, extentOf, isInTheOpen } from '../sim/rush.ts'
import type { ShipState, World } from '../sim/types.ts'
import type { Mark, RushInfo, SkyMark } from './frame.ts'

/** Planets this many kilometers away or closer have a name of their own, farther ones hide behind their places. */
const SAME_WAY = 0.045

/** How free flight is going. */
export function readRush(world: World, { rush }: ShipState): RushInfo | null {
  if (!rush) return null
  const { signal } = world.chance
  const system = systemOf(world.place)
  return {
    phase: rush.phase,
    charge: rush.phase === 'charge' ? clamp(rush.age / RUSH.chargeSeconds, 0, 1) : 1,
    speed: rush.phase === 'fly' ? rush.speed : 0,
    pace: rush.phase === 'fly' ? clamp((rush.speed * RUSH.crossingSeconds) / extentOf(system), 0, 1) : 0,
    signal: signal && rush.phase === 'fly' ? ENCOUNTER_TEXTS[signal.kind](CLANS[system].name).signal : null,
  }
}

/** Everything one could fly to, while there is nothing else to look at. */
export function readSky(world: World, me: ShipState, locate: (direction: Vec3) => Mark): SkyMark[] {
  if (!me.rush && !(isInTheOpen(world) && !me.jump)) return []
  const bodies = bodiesAround(world, me).toSorted((a, b) => a.distance - b.distance)
  const places = bodies.filter(({ place }) => place !== null)
  return bodies.flatMap(({ place, planet, direction, distance }) => {
    // A planet right behind one of its places would only write over it.
    const isCovered = planet !== null && places.some((other) => Math.hypot(other.direction.x - direction.x, other.direction.y - direction.y, other.direction.z - direction.z) < SAME_WAY)
    if (isCovered) return []
    const name = place ? PLACE_TEXTS[place].name : planet ? PLANET_NAMES[planet] : ''
    return [{ ...locate(direction), id: place ?? planet ?? '', name, detail: formatSystemDistance(distance), kind: place ? (PLACES[place].market ? 'station' : 'place') : 'planet' }]
  })
}
