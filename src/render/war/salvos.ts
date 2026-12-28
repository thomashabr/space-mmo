import { Color, MathUtils, type Object3D, Vector3 } from 'three'
import type { FlagshipKind } from '../../sim/types.ts'
import type { Blasts } from '../effects/blasts.ts'
import type { SpriteBatch } from '../effects/sprites.ts'

// The flagships shooting at each other over the heads of everybody else: Mara with a river
// of fire out of the mouth of The Hunger, Vela with a comb of rays from the towers of the
// Meridian. It hurts nobody but the other flagship.

interface Armament {
  /** Where the light comes out, in the axes of the flagship. */
  muzzles: readonly Vector3[]
  /** What the other side aims at. */
  wounds: readonly Vector3[]
  /** Meters. */
  width: number
  halo: number
  charge: number
}

const row = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i))

const ARMAMENTS: Record<FlagshipKind, Armament> = {
  meridian: {
    muzzles: row(9, (i) => new Vector3(0, -100 - 300 * Math.exp(-(((i * 14 - 60) / 44) ** 2)), i * 70 - 150)),
    wounds: [new Vector3(30, -80, -150), new Vector3(-20, -110, 60), new Vector3(24, -60, 320)],
    width: 7,
    halo: 30,
    charge: 60,
  },
  hunger: {
    muzzles: [new Vector3(0, -36, -300)],
    wounds: row(9, (i) => new Vector3(-40 + i * 10, 20 + ((i * 7) % 5) * 25, -300 + i * 105)),
    width: 32,
    halo: 150,
    charge: 480,
  },
}

/** Seconds of gathering light, of the beam itself and of its end. */
const CHARGE = 1.1
const BEAM = 1.5
const FADE = 0.5
const CRACKS_PER_SECOND = 5

const WHITE_HOT = new Color('#fff3df')

interface Salvo {
  shooter: FlagshipKind
  target: FlagshipKind
  from: Object3D
  to: Object3D
  light: Color
  wound: number
  age: number
}

const muzzle = new Vector3()
const wound = new Vector3()
const point = new Vector3()

export class Salvos {
  private readonly salvos: Salvo[] = []

  /** `from` and `to` are the hulls. The beam follows them wherever they drift. */
  fire(shooter: FlagshipKind, from: Object3D, target: FlagshipKind, to: Object3D, light: Color): void {
    this.salvos.push({ shooter, target, from, to, light, wound: Math.floor(Math.random() * ARMAMENTS[target].wounds.length), age: 0 })
  }

  clear(): void {
    this.salvos.length = 0
  }

  update(dt: number, sprites: SpriteBatch, blasts: Blasts): void {
    for (const salvo of this.salvos) {
      const before = salvo.age
      salvo.age += dt
      draw(salvo, before, dt, sprites, blasts)
    }
    while (this.salvos.length > 0 && this.salvos[0].age > CHARGE + BEAM + FADE) this.salvos.shift()
  }
}

function draw({ shooter, target, from, to, light, wound: aim, age }: Salvo, before: number, dt: number, sprites: SpriteBatch, blasts: Blasts): void {
  const { muzzles, width, halo, charge } = ARMAMENTS[shooter]
  const { wounds } = ARMAMENTS[target]
  muzzles.forEach((spot, i) => {
    // A comb of rays ripples from one end to the other.
    const late = i * 0.05
    const own = age - late
    muzzle.copy(spot).applyMatrix4(from.matrixWorld)
    // One ray looks for a single wound, many of them rake along the whole hull.
    wound.copy(wounds[muzzles.length > 1 ? i % wounds.length : aim]).applyMatrix4(to.matrixWorld)
    const gathering = MathUtils.smoothstep(own, 0, CHARGE)
    const strength = envelope(own - CHARGE)
    sprites.glow(muzzle, charge * (0.3 + gathering * 0.7), light, gathering * (strength > 0 ? 1.4 : 0.5) * fadeOf(own))
    if (strength <= 0) return
    const flicker = strength * (0.86 + Math.random() * 0.14)
    sprites.beam(muzzle, wound, halo, light, 0.42 * flicker)
    sprites.beam(muzzle, wound, width, light, 3.2 * flicker)
    sprites.beam(muzzle, wound, width * 0.36, WHITE_HOT, 2 * flicker)
    sprites.glow(wound, charge * 0.9, light, 0.9 * flicker)
    sprites.glow(wound, charge * 0.26, WHITE_HOT, 1.6 * flicker)
    if (before - late < CHARGE) blasts.crack(wound, point.set(0, 0, 0), width * 0.9)
    else if (Math.random() < (dt * CRACKS_PER_SECOND) / muzzles.length) {
      point.randomDirection().multiplyScalar(charge * 0.24).add(wound)
      blasts.crack(point, muzzle.set(0, 0, 0), width * MathUtils.randFloat(0.3, 0.7))
    }
  })
}

/** `age` counts from the first moment of the beam. */
const envelope = (age: number): number => MathUtils.smoothstep(age, 0, 0.07) * (1 - MathUtils.smoothstep(age, BEAM, BEAM + FADE))
const fadeOf = (age: number): number => 1 - MathUtils.smoothstep(age, CHARGE + BEAM, CHARGE + BEAM + FADE)
