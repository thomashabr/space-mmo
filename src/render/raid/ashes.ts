import { Color, MathUtils, Vector3 } from 'three'
import { RAID } from '../../sim/config.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import type { Puffs } from './puffs.ts'

const SPARKS = 190
const GLOWING = new Color('#ff6a26')
const WHITE_HOT = new Color('#ffdcae')

const spot = new Vector3()
const next = new Vector3()

/** Where a spark is on its way from the wreck back into one point, `share` from 0 to 1. */
function sparkAt(target: Vector3, i: number, share: number): Vector3 {
  // Two unrelated sequences, or distance and direction would grow together into a spiral.
  const own = (i * 0.754878) % 1
  const angle = i * 0.56984 * Math.PI * 2 + share * share * (5 + own * 5)
  const reach = (150 + own * 420) * (1 - share ** (2.2 + own)) * (0.35 + 0.65 * MathUtils.smoothstep(share, 0, 0.2))
  const height = Math.sin(i * 7.13) * 190 * (1 - share ** 2) + Math.sin(share * 5 + i) * 26 * (1 - share)
  return target.set(Math.cos(angle) * reach, height, Math.sin(angle) * reach)
}

/** After the great body is gone, its ash glows in the dark, starts to swirl and finds back together. */
export function drawAshes(middle: Vector3, age: number, sprites: SpriteBatch, puffs: Puffs): void {
  const share = MathUtils.clamp(age / RAID.ashesSeconds, 0, 1)
  const rising = MathUtils.smoothstep(share, 0.3, 1)
  for (let i = 0; i < SPARKS; i++) {
    sparkAt(spot, i, share)
    sparkAt(next, i, Math.min(1, share + 0.004)).sub(spot)
    const pace = next.length()
    if (pace < 1e-4) continue
    const twinkle = 0.55 + 0.45 * Math.sin(age * (5 + (i % 7)) + i)
    sprites.streak(spot.add(middle), next.divideScalar(pace), 5 + pace * 5, 1.5, i % 4 ? GLOWING : WHITE_HOT, twinkle * (0.5 + rising * 1.7))
  }
  // A small light that breathes faster and faster
  const breath = 0.7 + 0.3 * Math.sin(age * age * 2.6)
  for (let i = 0; i < 5; i++) {
    const angle = age * 1.3 + (i / 5) * Math.PI * 2
    spot.set(Math.cos(angle), Math.sin(angle * 1.7) * 0.6, Math.sin(angle)).multiplyScalar(34 * (1.2 - rising)).add(middle)
    puffs.add(spot, 26 + rising * 48, rising * 1.5 * breath, i * 3.1)
  }
  sprites.glow(middle, 30 + rising * 210, GLOWING, rising * breath)
  sprites.glow(middle, 10 + rising * 60, WHITE_HOT, rising ** 3 * 2.4 * breath)
}
