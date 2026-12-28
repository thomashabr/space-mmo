import { Color } from 'three'
import type { Faction, GunId, ProjectileState } from '../../sim/types.ts'
import { LIGHT } from '../palette.ts'

/** How the shots of one gun look on their way. */
export interface GunLook {
  color: Color
  length: number
  width: number
  strength: number
  /** Radius of the light around a shot, 0 for a bare streak. */
  halo: number
  /** Size of the flash at the muzzle compared to an ordinary gun. */
  flash: number
}

export const GUN_LOOKS: Record<GunId, GunLook> = {
  hail: { color: LIGHT.friend, length: 30, width: 0.62, strength: 2.6, halo: 0, flash: 1 },
  cloudburst: { color: new Color('#9ffbe4'), length: 15, width: 0.42, strength: 2.3, halo: 0, flash: 1.9 },
  thunder: { color: new Color('#6f86ff'), length: 13, width: 1.7, strength: 2.4, halo: 4.2, flash: 2.6 },
  lightning: { color: new Color('#dfeaff'), length: 120, width: 0.6, strength: 3.6, halo: 0, flash: 2.3 },
  balllightning: { color: new Color('#b9a2ff'), length: 9, width: 2.6, strength: 2.8, halo: 9, flash: 3 },
}

const PIRATE_GUN: GunLook = { color: LIGHT.foe, length: 20, width: 1.1, strength: 2.6, halo: 0, flash: 1 }
/** Pale and thin, so nobody takes the shots of a patrol for their own. */
const PATROL_GUN: GunLook = { color: LIGHT.patrol, length: 17, width: 0.5, strength: 2, halo: 0, flash: 0.8 }
/** Vela fights with long rays of light, Mara with lumps of glowing iron. */
const NAVAL_GUNS: Record<Faction, Omit<GunLook, 'color'>> = {
  vela: { length: 84, width: 0.62, strength: 2.9, halo: 0, flash: 1.6 },
  mara: { length: 17, width: 1.5, strength: 2.6, halo: 3.4, flash: 2 },
}
const inColor = (color: Color): Record<Faction, GunLook> => ({ vela: { ...NAVAL_GUNS.vela, color }, mara: { ...NAVAL_GUNS.mara, color } })
const OURS = inColor(LIGHT.friend)
const THEIRS = inColor(LIGHT.foe)

/** Guns without a name are those of ships nobody can buy. Our side and the other one shoot in different colors. */
export function lookOf({ gun, team, faction }: Pick<ProjectileState, 'gun' | 'team' | 'faction'>, isFoe: boolean): GunLook {
  if (gun) return GUN_LOOKS[gun]
  if (faction) return (isFoe ? THEIRS : OURS)[faction]
  return team === 'pirate' ? PIRATE_GUN : PATROL_GUN
}
