import type { LandmarkKind, Sphere } from '../types.ts'
import { city } from './city.ts'
import { drill } from './drill.ts'
import { gate } from './gate.ts'
import { key } from './key.ts'
import { station } from './station.ts'
import { whale } from './whale.ts'
import { wreck } from './wreck.ts'

/** Where ships and shots stop. Each in its own axes, with the front towards -Z. */
export const LANDMARK_BODIES: Record<LandmarkKind, Sphere[]> = { gate, station, wreck, key, whale, drill, city }
