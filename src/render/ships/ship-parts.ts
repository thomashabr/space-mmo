import { type BufferGeometry, type Color, type Material, type Matrix4, Vector3 } from 'three'
import type { FlameStyle } from '../effects/plume.ts'
import type { TrailStyle } from '../effects/trails.ts'

// What a ship on screen is made of. Shipyards build it, views draw it.

export interface ShipPart {
  geometry: BufferGeometry
  material: Material
  /** Solid parts cast and catch shadows. Light, glass and signs do not. */
  solid: boolean
  /** Transparent parts lie over the solid ones in this order. */
  order: number
}

/** The end of an engine. It turns in its joint to push the ship around, and everything else is measured from there. */
export interface EngineParts {
  joint: Vector3
  /** Engines are built once and brought to the size of every seat. */
  scale: number
  /** Radians it turns when the ship turns as fast as it can. */
  swing: number
  parts: ShipPart[]
  /** One flame for every nozzle. */
  mouths: { position: Vector3; radius: number }[]
  flame: FlameStyle
}

/** A gun turret, built one meter wide. */
export interface TurretParts {
  /** The middle of its foot, looking up along Y and forward along -Z. */
  place: Matrix4
  /** Its real width in meters. */
  size: number
  /** Turns around Y. */
  head: ShipPart[]
  /** Go up and down in the head. */
  barrels: ShipPart[]
}

/** Only one ship has wings that beat. They are measured from the joint they turn around. */
export interface WingParts {
  joint: Vector3
  /** 1 on the right, -1 on the left. */
  side: 1 | -1
  parts: ShipPart[]
}

export interface ShipParts {
  parts: ShipPart[]
  /** What is left of them from a certain distance on, in meters, the closest first. */
  far?: { from: number; parts: ShipPart[] }[]
  engines: EngineParts[]
  /** In the order of the hardpoints the rules know. */
  turrets?: TurretParts[]
  wings?: WingParts[]
  trails: {
    position: Vector3
    style: TrailStyle
    /** Brightness at full speed. Hard turns and boost light it up even more. */
    steady: number
    /** The wing it grows from. Its position is then measured from the joint of that wing. */
    wing?: number
  }[]
  /** Lamps that flash one after another, so that nobody runs into the ship in the dark. */
  beacons?: Vector3[]
  /** Paint on the pieces that remain when the ship blows up. */
  coat: Color[]
}

export const solid = (geometry: BufferGeometry, material: Material): ShipPart => ({ geometry, material, solid: true, order: 0 })
export const overlay = (geometry: BufferGeometry, material: Material, order = 0): ShipPart => ({ geometry, material, solid: false, order })

/** An engine that is one piece with its ship. */
export const fixedEngine = (mouth: Vector3, radius: number, flame: FlameStyle): EngineParts => ({
  joint: mouth,
  scale: 1,
  swing: 0,
  parts: [],
  mouths: [{ position: new Vector3(), radius }],
  flame,
})
