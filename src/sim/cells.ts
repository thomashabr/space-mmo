import { PLACES } from './atlas.ts'
import { dot, UP, type Vec3, vec3 } from './math.ts'
import type { PlaceId, World } from './types.ts'

// A place has no end. Space is cut into cubes and each cube always rolls the same
// dice, so everything is found again where it was, without remembering any of it.

export const FIELD_CELL = 500
/** Large things need more room than one cell can offer. A block of so many cells holds one of them at most. */
const BLOCK_CELLS = 3
export const BLOCK = BLOCK_CELLS * FIELD_CELL

export type CellIndex = readonly [x: number, y: number, z: number]
export type SeededDice = Pick<World, 'randomState'>

const cellOf = (value: number): number => Math.floor(value / FIELD_CELL)
export const cellAt = ({ x, y, z }: Vec3): CellIndex => [cellOf(x), cellOf(y), cellOf(z)]
export const blockOf = (cell: CellIndex): CellIndex => [Math.floor(cell[0] / BLOCK_CELLS), Math.floor(cell[1] / BLOCK_CELLS), Math.floor(cell[2] / BLOCK_CELLS)]
export const middleOf = ([x, y, z]: CellIndex, width = FIELD_CELL): Vec3 => vec3((x + 0.5) * width, (y + 0.5) * width, (z + 0.5) * width)

function scramble(parts: Iterable<number>): number {
  let seed = 0
  for (const part of parts) {
    seed = Math.imul(seed ^ part, 0x9e3779b1)
    seed ^= seed >>> 15
  }
  return seed | 0
}

const seeds = Object.fromEntries(Object.keys(PLACES).map((id) => [id, scramble([...id].map((letter) => letter.charCodeAt(0)))])) as Record<PlaceId, number>

/** Neighbouring cells need numbers that have nothing in common. */
export const diceOf = (place: PlaceId, ...numbers: number[]): SeededDice => ({ randomState: scramble([seeds[place], ...numbers]) })

/** Everything keeps close to a plane. Where there are no rocks to show it, that is the horizon. */
interface Plane {
  axis: Vec3
  thickness: number
}

const HORIZON: Plane = { axis: UP, thickness: 620 }
const planeOf = (place: PlaceId): Plane => PLACES[place].field ?? HORIZON

/** How crowded a place is somewhere, from 1 on its plane to 0 far away from it. */
export function crowdAt(place: PlaceId, position: Vec3): number {
  const { axis, thickness } = planeOf(place)
  return Math.exp(-((dot(position, axis) / thickness) ** 2))
}

/**
 * Cells that may hold something, up to some distance. All of them lie more or less flat,
 * so only the slice around their plane has to be searched, no matter how far one looks.
 */
export function* cellsAround(place: PlaceId, center: Vec3, reach: number): Generator<CellIndex> {
  const { axis, thickness } = planeOf(place)
  const steps = Math.ceil(reach / FIELD_CELL)
  const layers = Math.ceil((thickness * 2) / (axis.y * FIELD_CELL)) + 1
  const [cx, cy, cz] = cellAt(center)
  for (let x = cx - steps; x <= cx + steps; x++) {
    for (let z = cz - steps; z <= cz + steps; z++) {
      const plane = cellOf((-FIELD_CELL * ((x + 0.5) * axis.x + (z + 0.5) * axis.z)) / axis.y)
      const top = Math.min(cy + steps, plane + layers)
      for (let y = Math.max(cy - steps, plane - layers); y <= top; y++) yield [x, y, z]
    }
  }
}
