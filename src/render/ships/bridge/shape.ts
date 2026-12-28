import { Euler, MathUtils, Vector3 } from 'three'
import { curve, Skin } from '../kit/skin.ts'

// The captain's eyes are the origin here. Meters, the bow of the ship lies towards -Z.

/** How far the console wraps around the captain to each side, in degrees. */
export const WRAP = 72

/** From the front edge over the padded top down to the knees: position, distance from the captain and height. */
const profile = curve([
  [0, 0.86, -0.36],
  [0.14, 0.79, -0.299],
  [0.3, 0.72, -0.288],
  [0.42, 0.675, -0.306],
  [0.5, 0.655, -0.335],
  [0.74, 0.605, -0.43],
  [1, 0.55, -0.75],
])

/** A point around the captain, measured from their eyes. */
export function around(degrees: number, reach: number, height: number): Vector3 {
  const angle = MathUtils.degToRad(degrees)
  return new Vector3(Math.sin(angle) * reach, height, -Math.cos(angle) * reach)
}

/** The console rises towards the sides like a shallow bowl. */
export const onConsole = (degrees: number, reach: number, height: number): Vector3 => around(degrees, reach, height + (degrees / WRAP) ** 2 * 0.06)

/** `u` runs around the captain in degrees from left to right, `v` down the console towards them. */
export const consoleSkin = new Skin(
  (degrees, down) => {
    const [reach, height] = profile(down)
    return onConsole(degrees, reach, height)
  },
  [0.5, 0.01],
  -1,
)

export interface DialSeat {
  position: Vector3
  turn: Euler
  size: number
}

/** Dials lean back the way the console does. The one in the middle is bigger. */
export const DIALS: DialSeat[] = [-32, 0, 32].map((degrees) => ({
  position: onConsole(degrees, 0.615, -0.374),
  turn: new Euler(-0.46, -MathUtils.degToRad(degrees), 0, 'YXZ'),
  size: degrees === 0 ? 0.1 : 0.084,
}))
