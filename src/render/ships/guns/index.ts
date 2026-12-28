import type { GunId } from '../../../sim/types.ts'
import type { HullBox } from '../hulls/fittings.ts'
import { balllightning } from './balllightning.ts'
import { cloudburst } from './cloudburst.ts'
import { hail } from './hail.ts'
import { lightning } from './lightning.ts'
import { thunder } from './thunder.ts'

/** Builds a gun along -Z around the axis of its barrel. It swings around zero, and `muzzle` is where the shots come out. */
export type GunBuilder = (gun: HullBox, muzzle: number) => void

export interface GunModel {
  build: GunBuilder
  /** Meters from its bearing to the muzzle, as it was drawn. Every turret brings it to its own size. */
  length: number
  /** Twin guns keep this distance from the middle of a turret that is one meter wide. Large ones are alone. */
  apart: number
}

export const GUN_MODELS: Record<GunId, GunModel> = {
  hail: { build: hail, length: 3.6, apart: 0.14 },
  cloudburst: { build: cloudburst, length: 2.5, apart: 0.165 },
  thunder: { build: thunder, length: 3, apart: 0 },
  lightning: { build: lightning, length: 5.2, apart: 0.15 },
  balllightning: { build: balllightning, length: 3.4, apart: 0 },
}
