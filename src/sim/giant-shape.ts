import { mix, normalize, type Vec3, vec3 } from './math.ts'
import type { FlyingKind, GiantPartKind, Ore, Sphere } from './types.ts'

// What giants and flagships are made of as far as the rules care. All of them are given
// in meters with the nose towards -Z.

export interface GunMount {
  offset: Vec3
  /** Away from the hull. The gun cannot aim below its own deck. */
  up: Vec3
}

export interface GiantSpec {
  speed: number
  /** Radius of the circle it flies. */
  orbit: number
  /** Everything of the giant fits into this distance from its middle. */
  reach: number
  /** Nothing gets through here. */
  hull: Sphere[]
  /** A cage of ribs or pipes: ships bump into it, shots fly through its gaps. */
  cage: Sphere[]
  /** What its guns, the things that cover its heart, and the heart itself are. */
  parts: Record<'gun' | 'cover' | 'heart', GiantPartKind>
  guns: GunMount[]
  covers: Vec3[]
  heart: Vec3
  /** Escorts leave from here. */
  hangar: { exit: Vec3; crew: FlyingKind[]; total: number }
  loot: readonly (readonly [Ore, number])[]
  /** Seconds between the end of its heart and its own. */
  dying: number
}

/** Overlapping spheres along a line, thick enough at both ends. */
export function beads(from: Vec3, to: Vec3, startRadius: number, endRadius: number): Sphere[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)
  const count = Math.max(2, Math.ceil(length / (Math.min(startRadius, endRadius) * 0.9)) + 1)
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1)
    return {
      position: vec3(mix(from.x, to.x, t), mix(from.y, to.y, t), mix(from.z, to.z, t)),
      radius: mix(startRadius, endRadius, t),
    }
  })
}

const flip = ({ x, y, z }: Vec3): Vec3 => vec3(-x, y, z)

export const mirrored = (spheres: Sphere[]): Sphere[] => [...spheres, ...spheres.map(({ position, radius }) => ({ position: flip(position), radius }))]

export const gun = (offset: Vec3, up = vec3(0, 1, 0)): GunMount => ({ offset, up: normalize(up) })
/** The same gun on both sides. */
export const guns = (offset: Vec3, up = vec3(0, 1, 0)): GunMount[] => [gun(offset, up), gun(flip(offset), flip(up))]
/** The same point on both sides. */
export const pair = (offset: Vec3): Vec3[] => [offset, flip(offset)]
