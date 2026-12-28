import { PLACE_IDS, PLACES } from './atlas.ts'
import { ROCKS } from './config.ts'
import { GIANTS } from './giant-specs.ts'
import { addScaled, cross, distance, dot, normalize, scale, UP, type Vec3, vec3 } from './math.ts'
import { random, randomBetween, randomDirection } from './random.ts'
import { isBroken } from './rocks.ts'
import type { FieldSpec, PeakSpec, PlaceSpec } from './systems/system.ts'
import type { PlaceId, Rock, Sphere, World } from './types.ts'

// A field of rocks has no end. Space is cut into cubes and each cube always rolls
// the same dice, so a rock is found again where it was, without remembering any of them.

export const FIELD_CELL = 500
/** Mountains need more room than one cell can offer. Each of them has a block of so many cells to itself. */
const BLOCK_CELLS = 3
const BLOCK = BLOCK_CELLS * FIELD_CELL
/** From the middle of a mountain to its last peak at most. */
export const MOUNTAIN_REACH = 640
/** Rocks this close to a player can be hit. The picture draws the same field much further. */
const REACH = 2600
/** Room around the posts of pirates, who would otherwise wait inside of a rock. */
const POST_ROOM = 340

/** Room for arriving ships, for landmarks and for giants on their rounds. */
const clearings = Object.fromEntries(
  Object.entries(PLACES).map(([id, { clearings: fixed, guards, giant, wandererRoute }]) => {
    const rounds: Sphere[] = guards.map(({ post }) => ({ position: post, radius: POST_ROOM }))
    if (giant) rounds.push({ position: giant.around, radius: GIANTS[giant.kind].orbit + GIANTS[giant.kind].reach })
    if (wandererRoute) rounds.push({ position: wandererRoute, radius: GIANTS.marabou.orbit + GIANTS.marabou.reach })
    return [id, [...fixed, ...rounds]]
  }),
) as Record<PlaceId, Sphere[]>

const cellOf = (value: number): number => Math.floor(value / FIELD_CELL)

function scramble(parts: Iterable<number>): number {
  let seed = 0
  for (const part of parts) {
    seed = Math.imul(seed ^ part, 0x9e3779b1)
    seed ^= seed >>> 15
  }
  return seed | 0
}

const seeds = Object.fromEntries(PLACE_IDS.map((id) => [id, scramble([...id].map((letter) => letter.charCodeAt(0)))])) as Record<PlaceId, number>

/** Neighbouring cells need numbers that have nothing in common. */
const seedOf = (place: PlaceId, x: number, y: number, z: number): number => scramble([seeds[place], x, y, z])

/** How crowded a field is somewhere, from 1 on its plane to 0 far away from it. */
const crowdAt = ({ axis, thickness }: FieldSpec, position: Vec3): number => Math.exp(-((dot(position, axis) / thickness) ** 2))

/** One huge rock with a few others grown into it. */
function growMountain(id: string, middle: Vec3, radius: number, dice: Pick<World, 'randomState'>): Rock[] {
  const lumps = Array.from({ length: 2 + Math.floor(random(dice) * 3) }, () => ({
    position: addScaled(middle, randomDirection(dice), radius * randomBetween(dice, 0.55, 0.85)),
    radius: Math.max(ROCKS.mountain + 5, radius * randomBetween(dice, 0.42, 0.78)),
  }))
  return [{ position: middle, radius }, ...lumps].map(({ position, radius: girth }, i) => ({ id: `${id} m${i}`, position, radius: girth, ore: null, pieces: 0 }))
}

const RADIANS = Math.PI / 180

function raisePeak(place: PlaceId, { arrival }: PlaceSpec, { yaw, pitch, distance: reach, radius }: PeakSpec, index: number): Rock[] {
  const ahead = normalize(arrival.heading)
  const right = normalize(cross(ahead, UP))
  const level = Math.cos(pitch * RADIANS) * reach
  const flat = addScaled(scale(ahead, Math.cos(yaw * RADIANS) * level), right, Math.sin(yaw * RADIANS) * level)
  const middle = addScaled(addScaled(arrival.position, flat, 1), cross(right, ahead), Math.sin(pitch * RADIANS) * reach)
  return growMountain(`${place} peak ${index}`, middle, radius, { randomState: scramble([seeds[place], index, 41]) })
}

const peaks = Object.fromEntries(
  Object.entries(PLACES).map(([id, spec]) => [id, spec.peaks.flatMap((peak, i) => raisePeak(id as PlaceId, spec, peak, i))]),
) as Record<PlaceId, Rock[]>

/** The mountain of a block, which lies completely inside of it. */
function mountainIn(place: PlaceId, field: FieldSpec, x: number, y: number, z: number): Rock[] {
  // One more number keeps these dice apart from those of the cells.
  const dice = { randomState: scramble([seeds[place], x, y, z, 97]) }
  const radius = 170 + 210 * random(dice) ** 1.4
  const room = BLOCK / 2 - MOUNTAIN_REACH
  const spot = (cell: number): number => (cell + 0.5) * BLOCK + randomBetween(dice, -room, room)
  const middle = vec3(spot(x), spot(y), spot(z))
  if (random(dice) > field.mountains * crowdAt(field, middle)) return []
  const parts = growMountain(`${place} ${x} ${y} ${z}`, middle, radius, dice)
  return parts.some((part) => isInTheWay(place, part) || peaks[place].some((peak) => touches(peak, part, 60))) ? [] : parts
}

const touches = (one: Sphere, other: Sphere, gap: number): boolean => distance(one.position, other.position) < one.radius + other.radius + gap

/** Whether something would reach into a place that has to stay free. */
const isInTheWay = (place: PlaceId, { position, radius }: Sphere): boolean =>
  clearings[place].some((clearing) => distance(clearing.position, position) < clearing.radius + radius)

export function rocksInCell(place: PlaceId, x: number, y: number, z: number): Rock[] {
  const { field } = PLACES[place]
  if (!field) return []
  const block = [x, y, z].map((cell) => Math.floor(cell / BLOCK_CELLS))
  const mountains = [...peaks[place], ...mountainIn(place, field, block[0], block[1], block[2])]
  const rocks = mountains.filter(({ position }) => cellOf(position.x) === x && cellOf(position.y) === y && cellOf(position.z) === z)

  const middle = vec3((x + 0.5) * FIELD_CELL, (y + 0.5) * FIELD_CELL, (z + 0.5) * FIELD_CELL)
  const crowd = field.density * crowdAt(field, middle)
  if (crowd < 0.02) return rocks
  const dice = { randomState: seedOf(place, x, y, z) }
  const count = Math.floor(crowd + random(dice))
  for (let i = 0; i < count; i++) {
    const roll = random(dice)
    const radius = roll > 0.95 ? randomBetween(dice, 95, 165) : roll > 0.66 ? randomBetween(dice, 32, 74) : randomBetween(dice, 9, 28)
    // Large rocks stay near the middle of their cell, so they cannot grow into the next one.
    const room = FIELD_CELL / 2 - radius
    const position = vec3(
      middle.x + randomBetween(dice, -room, room),
      middle.y + randomBetween(dice, -room, room),
      middle.z + randomBetween(dice, -room, room),
    )
    const rich = radius < ROCKS.mountain && random(dice) < field.richness
    if (isInTheWay(place, { position, radius })) continue
    if ([...rocks, ...mountains].some((rock) => touches(rock, { position, radius }, 20))) continue
    rocks.push({
      id: `${place} ${x} ${y} ${z} ${i}`,
      position,
      radius,
      ore: rich ? field.ore : null,
      pieces: rich ? Math.round(3 + radius / 14) : 0,
    })
  }
  return rocks
}

/**
 * Cells with rocks up to some distance. All fields lie more or less flat, so
 * only the slice around their plane has to be searched, no matter how far one looks.
 */
export function* cellsAround(place: PlaceId, center: Vec3, reach: number): Generator<[x: number, y: number, z: number]> {
  const { field } = PLACES[place]
  if (!field) return
  const { axis, thickness } = field
  const steps = Math.ceil(reach / FIELD_CELL)
  const layers = Math.ceil((thickness * 2) / (axis.y * FIELD_CELL)) + 1
  const [cx, cy, cz] = [cellOf(center.x), cellOf(center.y), cellOf(center.z)]
  for (let x = cx - steps; x <= cx + steps; x++) {
    for (let z = cz - steps; z <= cz + steps; z++) {
      const plane = cellOf((-FIELD_CELL * ((x + 0.5) * axis.x + (z + 0.5) * axis.z)) / axis.y)
      const top = Math.min(cy + steps, plane + layers)
      for (let y = Math.max(cy - steps, plane - layers); y <= top; y++) yield [x, y, z]
    }
  }
}

/** Keeps `world.rocks` filled around everybody who plays. */
export function gatherRocks(world: World): void {
  const centers = world.ships.filter((ship) => ship.team === 'player' && ship.jump?.phase !== 'under way').map((ship) => ship.position)
  if (centers.length === 0) return
  const key = [world.place, ...centers.map(({ x, y, z }) => `${cellOf(x)} ${cellOf(y)} ${cellOf(z)}`)].join('|')
  if (key === world.rocksKey) return
  world.rocksKey = key
  const visited = new Set<string>()
  world.rocks = []
  for (const center of centers) {
    for (const [x, y, z] of cellsAround(world.place, center, REACH)) {
      const cell = `${x} ${y} ${z}`
      if (visited.has(cell)) continue
      visited.add(cell)
      world.rocks.push(...rocksInCell(world.place, x, y, z).filter((rock) => !isBroken(world, rock)))
    }
  }
}

export const piecesLeft = (world: World, rock: Rock): number => rock.pieces - (world.mined[rock.id] ?? 0)

/** Where a line from outside meets the surface of a rock. */
export const surfaceTowards = (rock: Rock, from: Vec3): Vec3 => {
  const reach = distance(rock.position, from)
  return addScaled(rock.position, vec3(from.x - rock.position.x, from.y - rock.position.y, from.z - rock.position.z), rock.radius / Math.max(reach, 1))
}
