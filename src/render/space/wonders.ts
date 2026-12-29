import { Color, type CubeTexture, type Object3D, type Texture, type Vector3, type WebGLRenderer } from 'three'
import { GOLD, type WonderKind } from '../../content/looks.ts'
import type { Quality } from '../quality.ts'
import { BlackHole } from './black-hole.ts'
import { Cage } from './cage.ts'
import { MendedSky } from './mended-sky.ts'
import { Beams } from './pulsar.ts'
import { WaterSurface } from './water-surface.ts'

/** Something at or around a star that no other system has. Lengths are in kilometers and the viewer is the origin. */
export interface Wonder {
  readonly mesh: Object3D
  /** How directly the star shines at the viewer, 0 to 1. Only for stars that do not shine evenly. */
  readonly pulse?: number
  /** Share of the star that shines past it, 0 to 1. */
  readonly open?: number
  /** A pattern that its light draws on everything in the system. */
  readonly ripples?: Texture
  /** `viewer` is the way from the star. The map draws the star `size` times larger, `lift` says how far it is open. */
  update(viewer: Vector3, time: number, size: number, lift: number): void
  dispose(): void
}

interface Star {
  /** Kilometers. */
  radius: number
  light: Color
  corona: Color
  sky: CubeTexture
}

const MAKERS: Record<WonderKind, (renderer: WebGLRenderer, star: Star, quality: Quality) => Wonder> = {
  pulsar: (_renderer, { corona }) => new Beams(corona),
  hole: (renderer, { radius, sky }, { skySize }) => new BlackHole(renderer, radius, sky, skySize),
  cage: (_renderer, { radius, light }) => new Cage(radius, light),
  surface: (renderer, { light, corona }, { stoneSize }) => new WaterSurface(renderer, light, corona, stoneSize),
  cracks: () => new MendedSky(new Color(GOLD)),
}

export const createWonder = (kind: WonderKind, renderer: WebGLRenderer, star: Star, quality: Quality): Wonder => MAKERS[kind](renderer, star, quality)
