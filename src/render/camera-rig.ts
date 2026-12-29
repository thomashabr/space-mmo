import { MathUtils, type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { Look } from '../input/look.ts'
import { isShaped } from '../sim/rocks.ts'
import { entryInto, type Solid } from '../sim/solids.ts'
import type { ShipState, Sight } from '../sim/types.ts'
import { copyQuat, copyVec } from './pose.ts'
import { HULL_VIEWS, type HullView } from './ships/hulls/views.ts'
import type { ShipView } from './ships/ship-view.ts'

export type ViewMode = 'outside' | 'bridge'

/** A view to start from, given relative to the ship. */
export interface CameraPose {
  offset: Vector3
  turn: Quaternion
  fov: number
}

const UP_AXIS = new Vector3(0, 1, 0)
const SIDE_AXIS = new Vector3(1, 0, 0)
const SWITCH_SECONDS = 0.55
const FOV = { outside: 60, bridge: 70 }
/** Degrees by which the view opens in the middle of a jump. */
const JUMP_STRETCH = 24
/** The view never gets narrower than this, so a phone held upright still sees sideways. */
const MIN_HORIZONTAL_FOV = MathUtils.degToRad(46)
/** Share of the usual distance to the ship. One notch closer than the closest leads onto the bridge. */
const ZOOM = { closest: 0.62, farthest: 2.1, notch: 1.13 }
/** Meters the camera keeps from rocks and walls behind it. */
const CLEARANCE = 5
/** Seconds of its own change of speed by which the ship runs ahead of the camera, and how many meters at most. */
const DRAG = { seconds: 0.075, reach: 9 }

/** Two ways of looking at one ship, and the way between them. Both follow the look of the pilot, never the nose. */
export class CameraRig {
  mode: ViewMode = 'outside'
  private readonly look: Look
  private zoom = 1
  private wantedZoom = 1
  /** 0 outside, 1 on the bridge. */
  private seat = 0
  /** Share of the way to the camera that no rock is blocking. */
  private free = 1
  private stretch = 0
  private trauma = 0
  private time = 0
  private started = false
  private readonly calm: boolean
  private readonly turn = new Quaternion()
  private readonly twist = new Quaternion()
  /** The camera as seen from the ship. */
  private readonly eye = new Vector3()
  private readonly inside = new Vector3()
  private readonly velocity = new Vector3()
  /** The velocity as the camera has noticed it so far. */
  private readonly noticed = new Vector3()
  private readonly drag = new Vector3()
  private readonly point = new Vector3()
  private entry: { pose: CameraPose; age: number; seconds: number } | null = null

  constructor(look: Look, reducedMotion: boolean) {
    this.look = look
    this.calm = reducedMotion
  }

  toggle(): void {
    this.mode = this.mode === 'outside' ? 'bridge' : 'outside'
  }

  /** Positive notches lead away from the ship. */
  zoomBy(notches: number): void {
    if (this.mode === 'bridge') {
      if (notches <= 0) return
      this.mode = 'outside'
      this.wantedZoom = ZOOM.closest
      return
    }
    const wanted = this.wantedZoom * ZOOM.notch ** notches
    if (wanted < ZOOM.closest / ZOOM.notch ** 0.6 && this.wantedZoom <= ZOOM.closest * 1.02) this.mode = 'bridge'
    this.wantedZoom = MathUtils.clamp(wanted, ZOOM.closest, ZOOM.farthest)
  }

  /** True once the camera is close enough for the bridge to surround it. */
  get seated(): boolean {
    return this.seat > 0.9
  }

  /** 0..1, used to fade between the two looks of the HUD. */
  get seatedness(): number {
    return MathUtils.smoothstep(this.seat, 0.6, 1)
  }

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount * (this.calm ? 0.25 : 1))
  }

  /** Call after a respawn or in a new place, otherwise the camera would sweep across all of it. */
  reset(): void {
    this.started = false
  }

  /** Glides from another view into the normal one. */
  enterFrom(pose: CameraPose, seconds: number): void {
    this.entry = { pose, age: 0, seconds }
  }

  /** What the pilot sees, in the words of the rules. Both use the same eye, otherwise the crosshair would lie. */
  sightOf(ship: ShipState): Sight {
    this.locate(viewOf(ship), copyQuat(this.twist, ship.orientation))
    const { x, y, z } = this.eye
    return { eye: { x, y, z }, direction: this.look.direction, leads: this.mode === 'bridge' }
  }

  /** Runs once for every picture, before anybody asks for the sight. `solids` are what the camera must not dive into. */
  settle(ship: ShipState, solids: readonly Solid[], dt: number): void {
    this.time += dt
    this.zoom = MathUtils.damp(this.zoom, this.wantedZoom, 11, dt)
    this.stretch = MathUtils.damp(this.stretch, ship.boosting ? 1 : 0, 3.2, dt)
    const target = this.mode === 'bridge' ? 1 : 0
    this.seat = MathUtils.clamp(this.seat + (Math.sign(target - this.seat) * dt) / SWITCH_SECONDS, 0, 1)

    copyVec(this.velocity, ship.velocity)
    if (!this.started) this.noticed.copy(this.velocity)
    this.noticed.lerp(this.velocity, 1 - Math.exp(-4.5 * dt))
    this.drag.subVectors(this.noticed, this.velocity).multiplyScalar(DRAG.seconds).clampLength(0, DRAG.reach)

    this.turn.setFromAxisAngle(UP_AXIS, this.look.yaw).multiply(this.twist.setFromAxisAngle(SIDE_AXIS, this.look.pitch))
    const free = this.measureRoom(ship, solids)
    // Away from an obstacle at once, back again without hurry.
    this.free = this.started ? MathUtils.damp(this.free, free, free < this.free ? 16 : 2.2, dt) : free
    this.started = true
  }

  /** `pace` of a jump runs from 0 to 1. */
  update(camera: PerspectiveCamera, ship: ShipView, state: ShipState, pace: number, dt: number): void {
    const { position, quaternion } = ship.root
    this.locate(viewOf(state), quaternion)
    camera.position.copy(position).add(this.eye)
    camera.quaternion.copy(this.turn)
    this.applyShake(camera, pace, dt)

    const t = this.seat * this.seat * (3 - 2 * this.seat)
    const fov = MathUtils.degToRad(MathUtils.lerp(FOV.outside, FOV.bridge, t) + (this.stretch * 9 + pace * JUMP_STRETCH) * (this.calm ? 0.3 : 1))
    const widened = 2 * Math.atan(Math.tan(MIN_HORIZONTAL_FOV / 2) / camera.aspect)
    camera.fov = MathUtils.radToDeg(Math.max(fov, widened))
    this.blendEntry(camera, position, dt)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  /** Where the camera hangs outside, before anything gets in its way. */
  private outsideOf({ outside }: HullView, target: Vector3): Vector3 {
    return target.copy(outside).multiplyScalar(this.zoom * (1 + this.stretch * 0.16)).applyQuaternion(this.turn).add(this.drag)
  }

  private locate(view: HullView, orientation: Quaternion): void {
    this.outsideOf(view, this.eye).multiplyScalar(this.free)
    if (this.seat === 0) return
    this.inside.copy(view.bridge).applyQuaternion(orientation)
    this.eye.lerp(this.inside, MathUtils.smootherstep(this.seat, 0, 1))
  }

  /** Looks for the first solid between the ship and the camera. */
  private measureRoom(ship: ShipState, solids: readonly Solid[]): number {
    const way = this.outsideOf(viewOf(ship), this.point)
    const length = way.length()
    way.divideScalar(length)
    let free = length
    const behind = { x: ship.position.x + way.x * length, y: ship.position.y + way.y * length, z: ship.position.z + way.z * length }
    for (const solid of solids) {
      const { position, radius, porous, yields } = solid
      if (porous || yields) continue
      if (isShaped(solid)) {
        const entry = entryInto(solid, ship.position, behind)
        if (entry !== null) free = Math.min(free, entry * length - CLEARANCE)
        continue
      }
      const [x, y, z] = [position.x - ship.position.x, position.y - ship.position.y, position.z - ship.position.z]
      const along = x * way.x + y * way.y + z * way.z
      const reach = radius + CLEARANCE
      if (along < 0 || along - reach > free) continue
      const aside = x * x + y * y + z * z - along * along
      if (aside < reach * reach) free = Math.min(free, along - Math.sqrt(reach * reach - aside))
    }
    return MathUtils.clamp(free / length, 0.3, 1)
  }

  private blendEntry(camera: PerspectiveCamera, shipPosition: Vector3, dt: number): void {
    if (!this.entry) return
    const { pose, seconds } = this.entry
    this.entry.age += dt
    const left = 1 - MathUtils.smootherstep(this.entry.age / seconds, 0, 1)
    camera.position.lerp(this.point.copy(pose.offset).add(shipPosition), left)
    camera.quaternion.slerp(pose.turn, left)
    camera.fov = MathUtils.lerp(camera.fov, pose.fov, left)
    if (left === 0) this.entry = null
  }

  private applyShake(camera: PerspectiveCamera, pace: number, dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.5)
    const rumble = this.calm ? 0 : this.stretch * 0.0012 + pace * 0.0022
    const strength = this.trauma * this.trauma * 0.045 + rumble
    if (strength === 0) return
    const { time } = this
    camera.rotateX(strength * (Math.sin(time * 71) + Math.sin(time * 43.7)) * 0.5)
    camera.rotateY(strength * (Math.sin(time * 63.1) + Math.cos(time * 38.3)) * 0.5)
    camera.rotateZ(strength * Math.sin(time * 51.7) * 0.8)
  }
}

function viewOf({ fit }: ShipState): HullView {
  if (!fit) throw new Error('Only ships of pilots have a camera.')
  return HULL_VIEWS[fit.hull]
}
