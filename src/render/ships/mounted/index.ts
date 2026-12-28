import type { BufferGeometry } from 'three'
import type { MountedKind } from '../../../sim/types.ts'
import type { NavalKind } from '../titans/armament.ts'
import { Assembly } from '../kit/assembly.ts'
import { buildEye } from './eye.ts'
import { buildFurnace } from './furnace.ts'
import { buildGenerator } from './generator.ts'
import { buildHeart } from './heart.ts'
import { buildTurret } from './turret.ts'

// Parts bolted to the giants of the pirates and to the boss. Meters, up is +Y, a turret aims
// towards -Z. Those of the flagships are in titans/armament.ts.

export type MountedLayer = 'paint' | 'metal' | 'glow'
export type FixtureKind = Exclude<MountedKind, NavalKind>

const BUILDERS: Record<FixtureKind, (part: Assembly<MountedLayer>) => void> = {
  turret: buildTurret,
  generator: buildGenerator,
  heart: buildHeart,
  feather: buildEye,
  furnace: buildFurnace,
}

export function createMountedGeometry(kind: FixtureKind): Record<MountedLayer, BufferGeometry> {
  const part = new Assembly<MountedLayer>()
  BUILDERS[kind](part)
  return { paint: part.take('paint'), metal: part.take('metal'), glow: part.take('glow') }
}
