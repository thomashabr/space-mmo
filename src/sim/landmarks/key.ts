import { type Vec3, vec3 } from '../math.ts'
import type { Sphere } from '../types.ts'
import { chain, ring } from './spheres.ts'

// The key of the Birdcage, almost two kilometers long: three rings to hold it by, a
// shaft, and a bit with the shape of a star cut into it. Both ends lie on the Z axis.

/** Three rings in the YZ plane around the front end of the shaft. Ships fit through all of them. */
export const BOW = {
  z: -520,
  radius: 168,
  thickness: 34,
  /** From the end of the shaft to the middle of a ring. */
  away: 214,
  /** Degrees around the end of the shaft, 0 points along it. */
  angles: [180, 66, -66],
} as const

export const SHAFT = { from: -520, to: 940, radius: 44 } as const

/** The bit hangs below the shaft. Its outline is given in meters along it and below its axis. */
export const BIT = {
  from: 590,
  to: 868,
  depth: 400,
  /** Half of it. */
  thickness: 26,
  /** Notches from its lower edge upwards: middle, width and depth. */
  notches: [
    { z: 658, width: 34, depth: 92 },
    { z: 738, width: 30, depth: 60 },
    { z: 812, width: 38, depth: 120 },
  ],
  star: { z: 729, y: -196, radius: 72 },
} as const

/** Where the thickest collars of the shaft sit. */
const COLLARS = { places: [-393, 527], radius: 80 } as const
/** Somebody put scaffolding on the shaft above the bit and has been looking for the lock ever since. */
const CAMP = { from: 628, to: 742, y: 68, radius: 36 } as const

/** The middle of a ring of the bow, seen from the middle of the key. */
export const ringAt = (degrees: number): { y: number; z: number } => {
  const angle = (degrees / 180) * Math.PI
  return { y: Math.sin(angle) * BOW.away, z: BOW.z + Math.cos(angle) * BOW.away }
}

/** Whether there is any metal at this point of the bit. */
function isMetal(y: number, z: number): boolean {
  const { star, notches, depth } = BIT
  if (Math.hypot(y - star.y, z - star.z) < star.radius * 0.8) return false
  return notches.every((notch) => Math.abs(z - notch.z) > notch.width / 2 || y > notch.depth - depth)
}

function fillBit(): Sphere[] {
  const spheres: Sphere[] = []
  const radius = BIT.thickness
  for (let y = -SHAFT.radius - 12; y >= -BIT.depth + radius * 0.8; y -= 36) {
    for (let z = BIT.from + radius * 0.8; z <= BIT.to - radius * 0.8; z += 38) if (isMetal(y, z)) spheres.push({ position: vec3(0, y, z), radius })
  }
  return spheres
}

/** A ring of the bow and the knob at its far end. */
function hoop(degrees: number): Sphere[] {
  const { y, z } = ringAt(degrees)
  const angle = (degrees / 180) * Math.PI
  const beyond = (meters: number): Vec3 => vec3(0, y + Math.sin(angle) * (BOW.radius + meters), z + Math.cos(angle) * (BOW.radius + meters))
  return [
    ...ring(BOW.radius, BOW.thickness, 30).map(({ position, radius }) => ({ position: vec3(0, y + position.y, z + position.x), radius })),
    ...chain(beyond(54), beyond(104), 22, 26),
  ]
}

export const key: Sphere[] = [
  ...BOW.angles.flatMap(hoop),
  ...chain(vec3(0, 0, SHAFT.from), vec3(0, 0, SHAFT.to), SHAFT.radius, 44),
  ...COLLARS.places.map((z) => ({ position: vec3(0, 0, z), radius: COLLARS.radius })),
  ...chain(vec3(0, CAMP.y, CAMP.from), vec3(0, CAMP.y, CAMP.to), CAMP.radius, 38),
  ...fillBit(),
]
