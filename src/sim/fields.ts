import { PLACES } from './atlas.ts'
import { BLOCK, blockOf, cellAt, type CellIndex, cellsAround, crowdAt, diceOf, FIELD_CELL, middleOf, type SeededDice } from './cells.ts'
import { isClosedToRocks } from './clearings.ts'
import { ROCKS } from './config.ts'
import { addScaled, cross, distance, normalize, scale, sub, UP, type Vec3, vec3 } from './math.ts'
import { random, randomBetween, randomDirection } from './random.ts'
import { surfaceOf } from './rocks.ts'
import { STONES } from './stones/index.ts'
import type { FieldSpec, SightSpot } from './systems/system.ts'
import type { PlaceId, Rock, Sphere, StoneKind, World } from './types.ts'

// The rocks of a place, see src/sim/cells.ts for how they are found.

/** From the middle of a mountain to its last peak at most. Each of them has a whole block of cells to itself. */
export const MOUNTAIN_REACH = 640

/** What a field is made of, even where only a few lonely peaks float. */
export const kindOf = (field: FieldSpec | null): StoneKind => field?.stones ?? 'lumps'

/** One huge rock with a few others around it. */
function growMountain(id: string, kind: StoneKind, middle: Vec3, radius: number, dice: SeededDice): Rock[] {
  const { away, size } = STONES[kind].offspring
  const offspring = Array.from({ length: 2 + Math.floor(random(dice) * 3) }, () => ({
    position: addScaled(middle, randomDirection(dice), radius * randomBetween(dice, ...away)),
    radius: Math.max(ROCKS.mountain + 5, radius * randomBetween(dice, ...size)),
  }))
  return [{ position: middle, radius }, ...offspring].map(({ position, radius: girth }, i) => ({ id: `${id} m${i}`, kind, position, radius: girth, ore: null, pieces: 0 }))
}

const RADIANS = Math.PI / 180

/** Something that was put into the view of whoever arrives. */
export function spotInView(place: PlaceId, { yaw, pitch, distance: reach }: SightSpot): Vec3 {
  const { arrival } = PLACES[place]
  const ahead = normalize(arrival.heading)
  const right = normalize(cross(ahead, UP))
  const level = Math.cos(pitch * RADIANS) * reach
  const flat = addScaled(scale(ahead, Math.cos(yaw * RADIANS) * level), right, Math.sin(yaw * RADIANS) * level)
  return addScaled(addScaled(arrival.position, flat, 1), cross(right, ahead), Math.sin(pitch * RADIANS) * reach)
}

const peaks = Object.fromEntries(
  (Object.keys(PLACES) as PlaceId[]).map((id) => [
    id,
    PLACES[id].peaks.flatMap((peak, i) => growMountain(`${id} peak ${i}`, kindOf(PLACES[id].field), spotInView(id, peak), peak.radius, diceOf(id, i, 41))),
  ]),
) as Record<PlaceId, Rock[]>

/** The mountain of a block, which lies completely inside of it. */
function mountainIn(place: PlaceId, field: FieldSpec, [x, y, z]: CellIndex): Rock[] {
  // One more number keeps these dice apart from those of the cells.
  const dice = diceOf(place, x, y, z, 97)
  const radius = 170 + 210 * random(dice) ** 1.4
  const middle = somewhereIn(dice, middleOf([x, y, z], BLOCK), BLOCK / 2 - MOUNTAIN_REACH)
  if (random(dice) > field.mountains * crowdAt(place, middle)) return []
  const parts = growMountain(`${place} ${x} ${y} ${z}`, kindOf(field), middle, radius, dice)
  return parts.some((part) => isClosedToRocks(place, part) || peaks[place].some((peak) => touches(peak, part, 60))) ? [] : parts
}

/** Anywhere up to so many meters from a point along each axis. */
export const somewhereIn = (dice: SeededDice, { x, y, z }: Vec3, room: number): Vec3 =>
  vec3(x + randomBetween(dice, -room, room), y + randomBetween(dice, -room, room), z + randomBetween(dice, -room, room))

export const touches = (one: Sphere, other: Sphere, gap: number): boolean => distance(one.position, other.position) < one.radius + other.radius + gap

/** Mountains that may reach into a cell, whether they stand in it or not. */
export function mountainsNear(place: PlaceId, cell: CellIndex): Rock[] {
  const { field } = PLACES[place]
  return field ? [...peaks[place], ...mountainIn(place, field, blockOf(cell))] : peaks[place]
}

const POCKET = 173
const POCKET_DENSITY = 1.9

const isPocket = (place: PlaceId, { pockets = 0 }: FieldSpec, [x, y, z]: CellIndex): boolean => pockets > 0 && random(diceOf(place, x, y, z, POCKET)) < pockets

const densityAt = (place: PlaceId, field: FieldSpec, block: CellIndex): number => (isPocket(place, field, block) ? POCKET_DENSITY : field.density)

/** Blocks on the plane of a place, picked at random. */
export const anyBlock = (dice: SeededDice): CellIndex => [Math.floor(randomBetween(dice, -16, 16)), 0, Math.floor(randomBetween(dice, -16, 16))]

/** The middle of some block full of ore, null where there is none. */
export function findPocket(world: World): Vec3 | null {
  const { field } = PLACES[world.place]
  if (!field) return null
  for (let attempt = 0; attempt < 400; attempt++) {
    const block = anyBlock(world)
    if (isPocket(world.place, field, block)) return vec3((block[0] + 0.5) * BLOCK, 0, (block[2] + 0.5) * BLOCK)
  }
  return null
}

export function rocksInCell(place: PlaceId, x: number, y: number, z: number): Rock[] {
  const { field } = PLACES[place]
  if (!field) return []
  const mountains = mountainsNear(place, [x, y, z])
  const rocks = mountains.filter(({ position }) => {
    const [mx, my, mz] = cellAt(position)
    return mx === x && my === y && mz === z
  })

  const middle = middleOf([x, y, z])
  const crowd = densityAt(place, field, blockOf([x, y, z])) * crowdAt(place, middle)
  if (crowd < 0.02) return rocks
  const dice = diceOf(place, x, y, z)
  const count = Math.floor(crowd + random(dice))
  for (let i = 0; i < count; i++) {
    const roll = random(dice)
    const radius = roll > 0.95 ? randomBetween(dice, 95, 165) : roll > 0.66 ? randomBetween(dice, 32, 74) : randomBetween(dice, 9, 28)
    // Large rocks stay near the middle of their cell, so they cannot grow into the next one.
    const position = somewhereIn(dice, middle, FIELD_CELL / 2 - radius)
    const rich = radius < ROCKS.mountain && random(dice) < field.richness
    if (isClosedToRocks(place, { position, radius })) continue
    if ([...rocks, ...mountains].some((rock) => touches(rock, { position, radius }, 20))) continue
    rocks.push({
      id: `${place} ${x} ${y} ${z} ${i}`,
      kind: kindOf(field),
      position,
      radius,
      ore: rich ? field.ore : null,
      pieces: rich ? Math.round(3 + radius / 14) : 0,
    })
  }
  return rocks
}

/** All rocks that reach into a ball. */
export function rocksInReach(place: PlaceId, spot: Vec3, reach: number): Rock[] {
  const ball = { position: spot, radius: reach }
  return [...cellsAround(place, spot, reach + FIELD_CELL)].flatMap((cell) => rocksInCell(place, ...cell)).concat(mountainsNear(place, cellAt(spot))).filter((rock) => touches(rock, ball, 0))
}

export const piecesLeft = (world: World, rock: Rock): number => rock.pieces - (world.mined[rock.id] ?? 0)

/** Where a line from outside meets the surface of a rock. */
export const surfaceTowards = (rock: Rock, from: Vec3): Vec3 => {
  const offset = sub(from, rock.position)
  return addScaled(rock.position, normalize(offset), surfaceOf(rock, offset))
}
