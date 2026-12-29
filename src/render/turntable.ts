import { Euler, MathUtils, Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { SHIPS } from '../sim/config.ts'
import type { HullId, Slot } from '../sim/types.ts'
import type { CameraPose } from './camera-rig.ts'
import { HULL_VIEWS } from './ships/hulls/views.ts'

/** Seconds for one lazy turn of the ship on display. */
const SECONDS_PER_TURN = 60
const FOV = 34
/** Tall screens have a wider view. */
const TALL_FOV = 52
/** From where the camera looks at the ship. */
const EYE = new Vector3(-0.92, 0.74, 3.9).normalize()
/** The width a ship takes to both sides while it turns, in multiples of its reach. */
const HALF_WIDTH = 1.24
/** How quickly the camera glides to a part and back. */
const GLIDE = 3.4
/** Close to a part the ship only sways, otherwise the part would turn away before anybody has seen it. */
const SWAY = { angle: 0.16, speed: 0.42 }

/** The free part of the screen, as shares of its width and height from the upper left corner. */
export interface Room {
  left: number
  right: number
  top: number
  bottom: number
}

const SIDES = ['left', 'right', 'top', 'bottom'] as const

interface Angles {
  yaw: number
  pitch: number
  roll: number
}

interface Shot extends Angles {
  /** What the camera looks at, in the axes of the ship. */
  focus: Vector3
  /** Share of the usual distance between the camera and the ship. */
  distance: number
}

const MIDDLE = new Vector3()

/** The best sight of the parts of one slot. Guns stand elsewhere on every hull, and all engines are at the stern. */
function shotOf(slot: Slot, hull: HullId): Shot {
  const { reach } = HULL_VIEWS[hull]
  switch (slot) {
    case 'hull':
      return { focus: MIDDLE, distance: 0.94, yaw: 2.42, pitch: 0.06, roll: 0 }
    case 'gun': {
      const [{ position, up }] = SHIPS[hull].hardpoints
      const isOnTheSide = up !== null && Math.abs(up.x) > 0.8
      const focus = new Vector3(position.x, position.y, position.z)
      return { focus, distance: 0.42, yaw: isOnTheSide ? 0.72 : 2.5, pitch: isOnTheSide ? 0.1 : 0.34, roll: 0 }
    }
    case 'engine':
      return { focus: new Vector3(0, 0, reach * 0.62), distance: 0.6, yaw: -0.42, pitch: -0.16, roll: 0 }
    case 'coat':
      return { focus: MIDDLE, distance: 0.8, yaw: 2.1, pitch: 0.24, roll: 0 }
  }
}

/** The same direction written as the angle closest to `reference`, so that the ship never turns the long way round. */
const closestTo = (reference: number, angle: number): number =>
  reference + MathUtils.euclideanModulo(angle - reference + Math.PI, Math.PI * 2) - Math.PI

/** Shows a ship at its berth: it turns by itself and by hand. */
export class Turntable {
  readonly turn = new Quaternion()
  private yaw = 2.35
  private pitch = 0
  private roll = 0
  private spin = 0
  private hull: HullId = 'ironclad'
  /** Glides from one size to the next when somebody walks along the shelf with ships. */
  private reach = HULL_VIEWS.ironclad.reach
  private rise = HULL_VIEWS.ironclad.rise
  private slot: Slot | null = null
  /** Where the ship is turning by itself. Null once somebody has taken it into their own hands. */
  private goal: Partial<Angles> | null = null
  private seconds = 0
  private readonly focus = MIDDLE.clone()
  private distance = 1
  /** Where the ship has its place between the words. */
  private readonly room: Room = { left: 0, right: 1, top: 0, bottom: 1 }
  private roomGoal = this.room
  private readonly angles = new Euler(0, 0, 0, 'YXZ')
  private readonly look = new Matrix4()

  constructor(handle: HTMLElement) {
    let last: { x: number; y: number } | null = null
    handle.addEventListener('pointerdown', (event) => {
      handle.setPointerCapture(event.pointerId)
      last = { x: event.clientX, y: event.clientY }
      this.goal = null
    })
    handle.addEventListener('pointermove', (event) => {
      if (!last) return
      this.spin = (event.clientX - last.x) * 0.0075
      this.yaw += this.spin
      this.pitch = MathUtils.clamp(this.pitch + (event.clientY - last.y) * 0.005, -0.5, 0.9)
      last = { x: event.clientX, y: event.clientY }
    })
    for (const type of ['pointerup', 'pointercancel'] as const) handle.addEventListener(type, () => (last = null))
  }

  /** Another ship rolls onto the turntable. */
  hold(hull: HullId): void {
    if (hull === this.hull) return
    this.hull = hull
    if (this.slot) this.goal = shotOf(this.slot, hull)
  }

  /** Glides close to the parts of one slot, or back to where the whole ship can be seen. */
  show(slot: Slot | null, room: Room): void {
    this.roomGoal = room
    if (slot === this.slot) return
    this.slot = slot
    this.seconds = 0
    this.goal = slot ? shotOf(slot, this.hull) : { pitch: 0, roll: 0 }
  }

  /** The words have moved without anybody watching. */
  resize(room: Room): void {
    this.roomGoal = room
    Object.assign(this.room, room)
  }

  update(dt: number): void {
    this.seconds += dt
    // A flick keeps turning for a moment before the lazy rotation takes over.
    this.spin *= Math.exp(-3.5 * dt)
    this.yaw += this.spin * dt * 12
    if (!this.slot) this.yaw += (dt / SECONDS_PER_TURN) * Math.PI * 2
    if (this.goal?.yaw !== undefined) {
      const sway = Math.sin(this.seconds * SWAY.speed) * SWAY.angle
      this.yaw = MathUtils.damp(this.yaw, closestTo(this.yaw, this.goal.yaw + sway), GLIDE, dt)
    }
    if (this.goal?.pitch !== undefined) this.pitch = MathUtils.damp(this.pitch, this.goal.pitch, GLIDE, dt)
    if (this.goal?.roll !== undefined) this.roll = MathUtils.damp(this.roll, this.goal.roll, GLIDE, dt)
    this.turn.setFromEuler(this.angles.set(this.pitch, this.yaw, this.roll))

    const { focus, distance } = this.slot ? shotOf(this.slot, this.hull) : { focus: MIDDLE, distance: 1 }
    this.focus.lerp(focus, 1 - Math.exp(-GLIDE * dt))
    this.distance = MathUtils.damp(this.distance, distance, GLIDE, dt)
    const { reach, rise } = HULL_VIEWS[this.hull]
    this.reach = MathUtils.damp(this.reach, reach, GLIDE, dt)
    this.rise = MathUtils.damp(this.rise, rise, GLIDE, dt)
    for (const side of SIDES) this.room[side] = MathUtils.damp(this.room[side], this.roomGoal[side], GLIDE, dt)
  }

  /** Puts the ship into the middle of the free part of the screen, as large as it fits. */
  frame(camera: PerspectiveCamera, ship: Vector3): CameraPose {
    const { aspect } = camera
    const { left, right, top, bottom } = this.room
    const fov = aspect < 1 ? TALL_FOV : FOV
    const halfHeight = Math.tan(MathUtils.degToRad(fov / 2))
    const halfWidth = halfHeight * aspect
    const fit = Math.max(HALF_WIDTH / (halfWidth * (right - left)), this.rise / (halfHeight * (bottom - top)))
    const away = EYE.clone().multiplyScalar(fit * this.reach * this.distance)
    const turn = new Quaternion().setFromRotationMatrix(this.look.lookAt(away, MIDDLE, camera.up))
    const sideways = Math.atan(halfWidth * (left + right - 1))
    const down = -Math.atan(halfHeight * (1 - top - bottom))
    turn.multiply(new Quaternion().setFromEuler(new Euler(down, sideways, 0, 'YXZ')))

    const offset = this.focus.clone().applyQuaternion(this.turn).add(away)
    camera.position.copy(ship).add(offset)
    camera.quaternion.copy(turn)
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return { offset, turn, fov }
  }
}
