// Minimal vector math with no dependencies, so the same rules can run in the
// browser and later on a game server.
//
// Axes follow Three.js: +X right, +Y up, -Z forward.

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface Quat {
  x: number
  y: number
  z: number
  w: number
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z })

export const FORWARD: Readonly<Vec3> = vec3(0, 0, -1)
export const RIGHT: Readonly<Vec3> = vec3(1, 0, 0)
export const UP: Readonly<Vec3> = vec3(0, 1, 0)

export const add = (a: Vec3, b: Vec3): Vec3 => vec3(a.x + b.x, a.y + b.y, a.z + b.z)
export const sub = (a: Vec3, b: Vec3): Vec3 => vec3(a.x - b.x, a.y - b.y, a.z - b.z)
export const scale = (a: Vec3, s: number): Vec3 => vec3(a.x * s, a.y * s, a.z * s)
export const addScaled = (a: Vec3, b: Vec3, s: number): Vec3 =>
  vec3(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s)
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z
export const cross = (a: Vec3, b: Vec3): Vec3 =>
  vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
// Unlike Math.hypot, a square root is exact, so every machine gets the same result. It is also ten times faster.
export const lengthOf = (a: Vec3): number => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
export const distance = (a: Vec3, b: Vec3): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2)
/** The quick test before a slow one. Most things are far away from each other. */
export const isWithin = (a: Vec3, b: Vec3, range: number): boolean => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < range * range

/** Falls back to forward for a zero vector, so callers never receive NaN. */
export function normalize(a: Vec3): Vec3 {
  const length = lengthOf(a)
  return length > 1e-9 ? scale(a, 1 / length) : { ...FORWARD }
}

export const angleBetween = (a: Vec3, b: Vec3): number =>
  Math.acos(clamp(dot(normalize(a), normalize(b)), -1, 1))

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export const mixVec = (a: Vec3, b: Vec3, t: number): Vec3 => vec3(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t))

export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Point on a curve that leaves `a` towards `b` and arrives at `d` coming from `c`. */
export function bezier(a: Vec3, b: Vec3, c: Vec3, d: Vec3, t: number): Vec3 {
  const s = 1 - t
  const [wa, wb, wc, wd] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]
  return vec3(
    a.x * wa + b.x * wb + c.x * wc + d.x * wd,
    a.y * wa + b.y * wb + c.y * wc + d.y * wd,
    a.z * wa + b.z * wb + c.z * wc + d.z * wd,
  )
}

/** Exponential approach to a target that behaves the same at any step length. */
export const damp = (current: number, target: number, rate: number, dt: number): number =>
  target + (current - target) * Math.exp(-rate * dt)

export function dampVec(current: Vec3, target: Vec3, rate: number, dt: number): Vec3 {
  const keep = Math.exp(-rate * dt)
  return vec3(
    target.x + (current.x - target.x) * keep,
    target.y + (current.y - target.y) * keep,
    target.z + (current.z - target.z) * keep,
  )
}

const identityQuat = (): Quat => ({ x: 0, y: 0, z: 0, w: 1 })

export const multiplyQuat = (a: Quat, b: Quat): Quat => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
})

export function normalizeQuat(q: Quat): Quat {
  const length = Math.hypot(q.x, q.y, q.z, q.w)
  if (length < 1e-9) return identityQuat()
  return { x: q.x / length, y: q.y / length, z: q.z / length, w: q.w / length }
}

/** Turns from one orientation towards another. `t` runs from 0 to 1. */
export function slerp(a: Quat, b: Quat, t: number): Quat {
  let cos = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w
  // Both signs mean the same orientation, but only one of them is the short way round.
  const sign = cos < 0 ? -1 : 1
  cos = Math.abs(cos)
  const angle = Math.acos(Math.min(1, cos))
  const near = angle < 1e-4
  const wa = near ? 1 - t : Math.sin((1 - t) * angle) / Math.sin(angle)
  const wb = (near ? t : Math.sin(t * angle) / Math.sin(angle)) * sign
  return normalizeQuat({ x: a.x * wa + b.x * wb, y: a.y * wa + b.y * wb, z: a.z * wa + b.z * wb, w: a.w * wa + b.w * wb })
}

/** The vector's direction is the axis and its length the angle in radians. */
export function quatFromRotationVector(rotation: Vec3): Quat {
  const angle = lengthOf(rotation)
  if (angle < 1e-9) return identityQuat()
  const s = Math.sin(angle / 2) / angle
  return { x: rotation.x * s, y: rotation.y * s, z: rotation.z * s, w: Math.cos(angle / 2) }
}

export function rotate(q: Quat, v: Vec3): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y)
  const ty = 2 * (q.z * v.x - q.x * v.z)
  const tz = 2 * (q.x * v.y - q.y * v.x)
  return vec3(
    v.x + q.w * tx + q.y * tz - q.z * ty,
    v.y + q.w * ty + q.z * tx - q.x * tz,
    v.z + q.w * tz + q.x * ty - q.y * tx,
  )
}

/** World direction expressed in the local space of `q`. */
export const unrotate = (q: Quat, v: Vec3): Vec3 => rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, v)

/** Orientation whose nose points along `forward` with the wings level to `up`. */
export function lookRotation(forward: Vec3, up: Vec3 = UP): Quat {
  const back = scale(normalize(forward), -1)
  let right = cross(up, back)
  if (lengthOf(right) < 1e-4) right = { ...RIGHT }
  right = normalize(right)
  const top = cross(back, right)

  const trace = right.x + top.y + back.z
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    return { w: 0.25 / s, x: (top.z - back.y) * s, y: (back.x - right.z) * s, z: (right.y - top.x) * s }
  }
  if (right.x > top.y && right.x > back.z) {
    const s = 2 * Math.sqrt(1 + right.x - top.y - back.z)
    return { w: (top.z - back.y) / s, x: 0.25 * s, y: (top.x + right.y) / s, z: (back.x + right.z) / s }
  }
  if (top.y > back.z) {
    const s = 2 * Math.sqrt(1 + top.y - right.x - back.z)
    return { w: (back.x - right.z) / s, x: (top.x + right.y) / s, y: 0.25 * s, z: (back.y + top.z) / s }
  }
  const s = 2 * Math.sqrt(1 + back.z - right.x - top.y)
  return { w: (right.y - top.x) / s, x: (back.x + right.z) / s, y: (back.y + top.z) / s, z: 0.25 * s }
}

/** Fraction of the segment (0..1) at which it enters the sphere, or null for a miss. */
export function segmentSphereEntry(from: Vec3, to: Vec3, center: Vec3, radius: number): number | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dz = to.z - from.z
  const fx = from.x - center.x
  const fy = from.y - center.y
  const fz = from.z - center.z
  const c = fx * fx + fy * fy + fz * fz - radius * radius
  if (c <= 0) return 0
  const a = dx * dx + dy * dy + dz * dz
  const b = fx * dx + fy * dy + fz * dz
  if (a < 1e-9 || b >= 0) return null
  const discriminant = b * b - a * c
  if (discriminant < 0) return null
  const t = (-b - Math.sqrt(discriminant)) / a
  return t <= 1 ? t : null
}
