import type { StoneKind } from '../types.ts'
import { corals } from './corals.ts'
import { cubes } from './cubes.ts'
import { lumps } from './lumps.ts'
import { seeds } from './seeds.ts'
import { shards } from './shards.ts'
import type { StoneFamily } from './stone.ts'

export { REACH, reachOfStone, type Stone, type StoneFamily } from './stone.ts'

/** Every field is made of one kind. */
export const STONES: Record<StoneKind, StoneFamily> = { lumps, seeds, corals, shards, cubes }
