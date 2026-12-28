// The body of the Firebird in meters, chest towards -Z. The graphics hang his plates
// on the same bones, so what you see is what you can hit.

import { beads } from './giant-shape.ts'
import { add, addScaled, lookRotation, mix, normalize, type Quat, rotate, smoothstep, sub, type Vec3, vec3 } from './math.ts'
import { randomBetween } from './random.ts'
import type { Shelter, Sphere, World } from './types.ts'

const DEGREE = Math.PI / 180

/** The burning heart in the middle of his chest. */
export const HEART = vec3(0, 26, -46)
export const BEAK = vec3(0, 158, -66)
const SHOULDER = vec3(46, 92, 6)
/** Length of an arm along its bones. Folded, it gets shorter. */
const ARM = 340
const FOLDED = 0.6
const ARM_STEPS = 16
/** Feathers on one wing, from the shoulder to the wrist. */
export const PLUMES = 9
/** Feathers that carry a burning eye. */
const EYED = [2, 5, 8] as const
export const EYES = EYED.length * 2

/** `spread` is 0 when the wings are wrapped around the body and 1 when they are open, `beat` from -1 to 1 lifts them. */
export interface WingPose {
  spread: number
  beat: number
}

export interface Plume {
  root: Vec3
  /** From the arm to the tip. */
  direction: Vec3
  /** Where its front looks. */
  face: Vec3
  length: number
}

export interface Wing {
  /** Points from the shoulder to the wrist. */
  arm: Vec3[]
  plumes: Plume[]
}

/** Around the body: 0 points away from it, 90 to the front, 180 back to the other side. */
const yawAt = (u: number, { spread }: WingPose): number => mix(mix(28, 172, u), mix(-14, 24, u), spread) * DEGREE
const liftAt = (u: number, { spread, beat }: WingPose): number => (mix(mix(30, -34, u), mix(40, -14, u), spread) + beat * 7 * u) * DEGREE
/** Direction of a feather in the plane of the wing: -90 hangs down, 90 stands up. */
const fanAt = (u: number, { spread, beat }: WingPose): number => (mix(mix(-96, -84, u), mix(-104, 64, u ** 1.12), spread) + beat * 6 * u) * DEGREE
export const plumeLength = (u: number): number => mix(196, 316, smoothstep(0, 1, u))

const outwardAt = (yaw: number): Vec3 => vec3(Math.cos(yaw), 0, -Math.sin(yaw))

/** The right wing. The left one is its mirror image. */
export function wingAt(pose: WingPose): Wing {
  const step = (ARM * mix(FOLDED, 1, pose.spread)) / ARM_STEPS
  const arm = [SHOULDER]
  for (let i = 0; i < ARM_STEPS; i++) {
    const u = (i + 0.5) / ARM_STEPS
    const lift = liftAt(u, pose)
    const outward = outwardAt(yawAt(u, pose))
    arm.push(addScaled(arm[i], vec3(outward.x * Math.cos(lift), Math.sin(lift), outward.z * Math.cos(lift)), step))
  }
  const plumes = Array.from({ length: PLUMES }, (_, i): Plume => {
    const u = i / (PLUMES - 1)
    const outward = outwardAt(yawAt(u, pose))
    const fan = fanAt(u, pose)
    return {
      root: arm[Math.round(u * ARM_STEPS)],
      direction: vec3(outward.x * Math.cos(fan), Math.sin(fan), outward.z * Math.cos(fan)),
      face: vec3(outward.z, 0, -outward.x),
      length: plumeLength(u),
    }
  })
  return { arm, plumes }
}

export const mirror = ({ x, y, z }: Vec3): Vec3 => vec3(-x, y, z)

/** Middle of each burning eye. The first half belongs to the right wing. */
export function eyeSpots(pose: WingPose): Vec3[] {
  const { plumes } = wingAt(pose)
  const right = EYED.map((index) => {
    const { root, direction, face, length } = plumes[index]
    return addScaled(addScaled(root, direction, length * 0.66), face, 16)
  })
  return [...right, ...right.map(mirror)]
}

const TORSO: readonly Sphere[] = [
  ...beads(vec3(0, -84, 8), vec3(0, 24, 4), 28, 48),
  ...beads(vec3(0, 62, 4), vec3(0, 128, -2), 38, 22),
  ...beads(vec3(0, 160, -14), vec3(0, 156, -54), 22, 9),
  ...beads(vec3(0, -112, 16), vec3(0, -330, 62), 26, 15),
]

/** Everything hard about him, in his own axes. */
export function bodyOf(pose: WingPose): Sphere[] {
  const { arm } = wingAt(pose)
  const bones = arm.filter((_, i) => i % 2 === 1).map((position) => ({ position, radius: 17 }))
  return [...TORSO, ...bones, ...bones.map(({ position, radius }) => ({ position: mirror(position), radius }))]
}

/** He sleeps in a dead gate, large enough for his open wings. Meters from its middle to the middle of the hoop. */
export const HOOP_RADIUS = 650
/** It breaks into as many pieces, and each of them can hide a ship. */
export const SHELTERS = 10
export const SHELTER_ARC = (Math.PI * 2) / SHELTERS

/** A piece of the hoop. Its middle lies in the origin, the middle of the gate on the -X axis. */
const SHELTER_BODY: readonly Sphere[] = [-0.42, -0.21, 0, 0.21, 0.42].map((share) => {
  const angle = share * SHELTER_ARC
  return { position: vec3((Math.cos(angle) - 1) * HOOP_RADIUS, Math.sin(angle) * HOOP_RADIUS, 0), radius: 58 }
})

export const shelterSpheres = ({ position, orientation }: Shelter): Sphere[] =>
  SHELTER_BODY.map((bead) => ({ position: add(position, rotate(orientation, bead.position)), radius: bead.radius }))

/** Where the pieces come to rest: all around him, more of them on the side his guests come from. */
export function scatterShelters(world: Pick<World, 'randomState'>, middle: Vec3): Shelter[] {
  return Array.from({ length: SHELTERS }, (_, i): Shelter => {
    const angle = i * SHELTER_ARC + randomBetween(world, -0.12, 0.12)
    const reach = randomBetween(world, 0.92, 1.12)
    const depth = i % 2 ? randomBetween(world, -340, 120) : randomBetween(world, 420, 820)
    const position = vec3(middle.x + Math.cos(angle) * 840 * reach, middle.y + Math.sin(angle) * 480 * reach, middle.z + depth)
    // Its broad side faces him, so that it throws a shadow worth hiding in.
    const outward = normalize(sub(position, middle))
    const roll = randomBetween(world, 0, Math.PI * 2)
    const across = rotate(lookRotation(outward), vec3(Math.cos(roll), Math.sin(roll), 0))
    return { position, orientation: lookRotation(outward, across), standing: true }
  })
}

/** Behind a piece, as seen from the fire. */
export const behind = ({ position }: Shelter, fire: Vec3): Vec3 => addScaled(position, normalize(sub(position, fire)), 125)

/** Moves a point of his body into the place. */
export const onBody = ({ position, orientation }: { position: Vec3; orientation: Quat }, spot: Vec3): Vec3 =>
  add(position, rotate(orientation, spot))

/** He never stops breathing. */
export const beatAt = (time: number): number => Math.sin(time * 1.15)
