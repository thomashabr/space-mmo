import type { BufferGeometry, Material } from 'three'

/** One material of something that floats around, for a close look and for a distant one. */
export interface FlotsamPart {
  near: BufferGeometry
  /** Null if nobody would miss it from afar. */
  far: BufferGeometry | null
  material: Material
  /** Lamps follow the beat of the thing, everything else wears its color. */
  isLamp: boolean
  /** Transparent parts lie over the solid ones in this order. */
  order: number
}

export interface FlotsamModel {
  parts: FlotsamPart[]
  /** From its middle to its farthest point, in the units it was built in. */
  reach: number
}
