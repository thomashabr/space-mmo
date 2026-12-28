import { type Object3D, Quaternion, Vector3 } from 'three'
import type { Quat, Vec3 } from '../sim/math.ts'

/** Whatever the rules move remembers where it was one step ago. */
export interface Moving {
  position: Vec3
  lastPosition: Vec3
  orientation: Quat
  lastOrientation: Quat
}

const from = new Vector3()
const to = new Vector3()
const fromTurn = new Quaternion()
const toTurn = new Quaternion()

export const copyVec = (target: Vector3, { x, y, z }: Vec3): Vector3 => target.set(x, y, z)
export const copyQuat = (target: Quaternion, { x, y, z, w }: Quat): Quaternion => target.set(x, y, z, w)
export const toVector = (source: Vec3): Vector3 => copyVec(new Vector3(), source)

/** The picture runs faster than the rules, so everything is drawn on its way between two steps. */
export const placeBetween = (target: Vector3, { lastPosition, position }: Pick<Moving, 'position' | 'lastPosition'>, alpha: number): Vector3 =>
  target.copy(copyVec(from, lastPosition)).lerp(copyVec(to, position), alpha)

export const turnBetween = (target: Quaternion, { lastOrientation, orientation }: Pick<Moving, 'orientation' | 'lastOrientation'>, alpha: number): Quaternion =>
  target.slerpQuaternions(copyQuat(fromTurn, lastOrientation), copyQuat(toTurn, orientation), alpha)

export function poseBetween(body: Object3D, state: Moving, alpha: number): void {
  placeBetween(body.position, state, alpha)
  turnBetween(body.quaternion, state, alpha)
  body.updateMatrixWorld()
}
