import { type CellIndex, cellAt, cellsAround } from './cells.ts'
import { rocksInCell } from './fields.ts'
import { isGone } from './flotsam/breaking.ts'
import { flotsamInCell, whereabouts } from './flotsam/index.ts'
import { FLOTSAM } from './flotsam/kinds.ts'
import { isBroken } from './rocks.ts'
import type { Flotsam, World } from './types.ts'

/** Whatever is this close to a player can be hit. The picture draws the same space much further. */
const REACH = 2600

/** Groups are remembered for everybody, so whoever moves away from home has to be a copy. */
const copyOf = (one: Flotsam): Flotsam => ({ ...one })

/** Keeps the world filled around everybody who plays. */
export function gatherSurroundings(world: World): void {
  const centers = world.ships.filter((ship) => ship.team === 'player' && ship.jump?.phase !== 'under way' && ship.rush?.phase !== 'leave' && ship.rush?.phase !== 'fly').map((ship) => ship.position)
  if (centers.length === 0) return
  const key = [world.place, ...centers.map((center) => cellAt(center).join(' '))].join('|')
  if (key === world.surroundings) return
  world.surroundings = key
  const cells = new Map<string, CellIndex>()
  for (const center of centers) for (const cell of cellsAround(world.place, center, REACH)) cells.set(cell.join(' '), cell)
  world.rocks = [...cells.values()].flatMap((cell) => rocksInCell(world.place, ...cell)).filter((rock) => !isBroken(world, rock))
  world.flotsam = [...cells.values()].flatMap((cell) => flotsamInCell(world.place, cell)).filter((one) => !isGone(world, one)).map(copyOf)
}

/** The living do not wait for anybody. */
export function moveSurroundings(world: World): void {
  for (const one of world.flotsam) if (FLOTSAM[one.thing].roam) one.position = whereabouts(one, world.time)
}
