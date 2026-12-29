import { PLACES, PLANETS, planetSeenFrom, SYSTEMS, systemOf, towardsStar } from './atlas.ts'
import { damageShip } from './combat.ts'
import { HEAT } from './config.ts'
import { addScaled, distance, dot, lengthOf, scale, sub, type Vec3 } from './math.ts'
import { specOf } from './ships.ts'
import type { Solid } from './solids.ts'
import type { PlanetId, ShipState, World, WorldEvent } from './types.ts'

/** Ships glide over the thick air of a planet at this many radii. Nobody can fly into one. */
const SKIM_HEIGHT = 1.03

/** Only planets this many radii away are worth the trouble. */
const NEARBY = 3.5

const closestPlanet = ({ place, origin }: World): PlanetId | undefined =>
  PLACES[place].planet ?? SYSTEMS[systemOf(place)].planets.find((id) => distance(PLANETS[id].position, origin) < PLANETS[id].radius * NEARBY)

export function skimPlanet(world: World, ship: ShipState): void {
  const planet = closestPlanet(world)
  if (!planet) return
  const middle = planetSeenFrom(planet, world.origin)
  const offset = sub(ship.position, middle)
  const height = lengthOf(offset)
  const lowest = PLANETS[planet].radius * 1000 * SKIM_HEIGHT
  if (height >= lowest) return
  const outward = scale(offset, 1 / height)
  ship.position = addScaled(middle, outward, lowest)
  const sinking = dot(ship.velocity, outward)
  if (sinking < 0) ship.velocity = addScaled(ship.velocity, outward, -sinking)
}

const SHADE_REACH = 3000

/** Something large enough stands between the ship and the star. */
function isShaded(position: Vec3, star: Vec3, solids: readonly Solid[]): boolean {
  return solids.some((solid) => {
    if (solid.porous || solid.yields) return false
    const offset = sub(solid.position, position)
    const along = dot(offset, star)
    if (along < 0 || along > SHADE_REACH) return false
    return dot(offset, offset) - along * along < solid.radius * solid.radius
  })
}

/** Close to the star a shield only recovers in the shade, and a ship that never hides burns. */
export function stepHeat(world: World, ship: ShipState, solids: readonly Solid[], dt: number, events: WorldEvent[]): void {
  const { scorching } = PLACES[world.place]
  const exposed = scorching && !isShaded(ship.position, towardsStar(world.origin), solids)
  ship.heat = Math.min(1, Math.max(0, ship.heat + (exposed ? dt / HEAT.secondsToOverheat : -dt / HEAT.secondsToCool)))
  if (!exposed) return
  ship.secondsSinceDamage = Math.min(ship.secondsSinceDamage, Math.max(0, specOf(ship).shieldDelay - 1))
  // One burn after another instead of a trickle, so that it sounds and looks like damage.
  const burns = Math.floor(world.time / HEAT.pulse) > Math.floor((world.time - dt) / HEAT.pulse)
  if (ship.heat === 1 && burns) damageShip(ship, HEAT.damage, ship.position, null, events)
}
