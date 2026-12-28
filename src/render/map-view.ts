import { MathUtils, Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { PLACES, PLANETS, SYSTEM_IDS, SYSTEMS } from '../sim/atlas.ts'
import type { Vec3 } from '../sim/math.ts'
import type { PlanetId, SystemId } from '../sim/types.ts'

const OPEN_SECONDS = 0.9
const CLOSE_SECONDS = 0.55
/** From a system out to the whole galaxy, or back. */
const ZOOM_SECONDS = 1.05
const VEIL_SECONDS = 0.18
const FOV = 34

export type MapLevel = 'system' | 'galaxy'

/** Shares of the screen. */
interface Inset {
  top: number
  right: number
  bottom: number
  left: number
}

interface Layout {
  /** Degrees above the plane of the system. */
  tilt: number
  /** Planets would be mere dots from here, so the map draws them this many times larger. */
  magnify: number
  /** Room around the places. */
  inset: Inset
  /** What the title and the card need when a place would end up below them. */
  crowded: Pick<Inset, 'top' | 'right'>
}

const LAYOUTS: Record<'upright' | 'wide' | 'tight', Layout> = {
  /** There is height to spare, so the system is seen almost from the top. */
  upright: { tilt: 74, magnify: 12, inset: { top: 0.14, right: 0.17, bottom: 0.44, left: 0.13 }, crowded: { top: 0.21, right: 0.17 } },
  wide: { tilt: 52, magnify: 7, inset: { top: 0.17, right: 0.17, bottom: 0.11, left: 0.08 }, crowded: { top: 0.27, right: 0.3 } },
  /** The card needs most of the height or more than a quarter of the width, so it gets a side of its own. */
  tight: { tilt: 52, magnify: 7, inset: { top: 0.17, right: 0.3, bottom: 0.11, left: 0.06 }, crowded: { top: 0.27, right: 0.3 } },
}
/** Where the title ends and the card begins, counted from the top left corner. */
const TITLE_END = { x: 0.4, y: 0.24 }
const CARD_START = { x: 0.7, y: 0.6 }
const TIGHT_ASPECT = 1.9
const TIGHT_WIDTH = 920
/** Size of the system for which the planets above are enlarged. Smaller ones need less of it. */
const USUAL_EXTENT = 9200
/** Share of the way out in which the chart of the galaxy takes over from the system. */
const HANDOVER = { from: 0.28, to: 0.62 }

function layoutFor(aspect: number): Layout {
  if (aspect < 1) return LAYOUTS.upright
  return aspect > TIGHT_ASPECT || window.innerWidth < TIGHT_WIDTH ? LAYOUTS.tight : LAYOUTS.wide
}

/** Kilometers from the star to the farthest place. */
const extentOf = (system: SystemId): number =>
  Math.max(...SYSTEMS[system].places.map((id) => Math.hypot(PLACES[id].position.x, PLACES[id].position.z)))

/** Everything that has to be visible on the map of a system, its star with some room around it included. */
function spotsOf(system: SystemId): Vec3[] {
  const room = extentOf(system) * 0.42
  const around = [-1, 1].flatMap((side) => [
    { x: side * room, y: 0, z: 0 },
    { x: 0, y: 0, z: side * room },
  ])
  return [...SYSTEMS[system].places.map((id) => PLACES[id].position), ...around]
}

const STARS = SYSTEM_IDS.map((id) => SYSTEMS[id].position)

/** Where the camera stands and what is in the middle of its picture. */
interface Frame {
  eye: Vector3
  center: Vector3
  /** Every point as it appears, -1 to 1 from left to right and from the bottom to the top. */
  seen: Seen[]
}

interface Seen {
  x: number
  y: number
}

/** What the rest of the picture has to know about the map. */
export interface Overview {
  /** The system on screen. */
  system: SystemId
  /** How much larger planets have to be drawn. */
  magnify: number
  /** 0 beside the ship, 1 on the map. */
  lift: number
  /** Position above the galaxy in thousands of light years, and how much of the system it already covers. */
  chart: { eye: Vector3; fade: number }
  /** 1 is black. Hides the way back from a system the ship is not in. */
  veil: number
}

const turn = new Quaternion()
const matrix = new Matrix4()
const point = new Vector3()

/**
 * The map is no picture, it is the system itself seen from high above. Opening it
 * pulls the view up from the ship until all planets fit in, and even farther
 * until the star is only one of many.
 */
export class MapView {
  isOpen = false
  level: MapLevel = 'system'
  /** 0 beside the ship, 1 above the system. */
  private lift = 0
  /** 0 above the system, 1 above the galaxy. */
  private zoom = 0
  private veil = 0
  private home: SystemId = 'jewelbox'
  private system: SystemId = 'jewelbox'
  private readonly chartEye = new Vector3()

  /** Whether the ship still has to be hidden behind the view of the system. */
  get active(): boolean {
    return this.isOpen || this.lift > 0
  }

  /** Everything is in its place and labels can appear. */
  get settled(): boolean {
    return this.lift === 1 && this.veil === 0 && this.zoom === (this.level === 'galaxy' ? 1 : 0)
  }

  open(home: SystemId, level: MapLevel): void {
    this.isOpen = true
    this.home = this.system = home
    this.level = level
    this.zoom = 0
  }

  /** Looks at another part of the map. */
  show(level: MapLevel, system: SystemId): void {
    this.level = level
    this.system = system
  }

  close(): void {
    this.isOpen = false
    this.level = 'system'
    // The galaxy hides the change to the system of the ship.
    if (this.zoom > HANDOVER.to) this.system = this.home
  }

  /** Drops back to the ship at once. */
  reset(): void {
    Object.assign(this, { isOpen: false, level: 'system', lift: 0, zoom: 0, veil: 0 })
  }

  /** Moves the camera away from the ship. `viewer` becomes the new point of view. */
  update(camera: PerspectiveCamera, viewer: Vector3, dt: number): Overview {
    this.advance(dt)
    const { system, lift, veil, zoom } = this
    const chart = { eye: this.chartEye, fade: MathUtils.smoothstep(zoom, HANDOVER.from, HANDOVER.to) }
    if (lift === 0) return { system, magnify: 1, lift, chart, veil }
    const t = MathUtils.smootherstep(lift, 0, 1)
    const layout = layoutFor(camera.aspect)
    const { eye, center } = frameClear(spotsOf(system), layout, camera.aspect)
    turn.setFromRotationMatrix(matrix.lookAt(eye, center, camera.up))
    // On the way out the system shrinks to a point before the galaxy takes over.
    eye.lerp(center, -9 * MathUtils.clamp(zoom / HANDOVER.to, 0, 1) ** 3)
    // First away from the ship, then up. A straight line would rush past the planet next door.
    viewer.lerp(eye, t ** 2.2)
    camera.quaternion.slerp(turn, MathUtils.smootherstep(lift, 0, 0.8))
    camera.fov = MathUtils.lerp(camera.fov, FOV, t)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if (chart.fade > 0) this.placeChart(layout, camera.aspect)
    return { system, magnify: MathUtils.lerp(1, magnifyFor(system, layout), t ** 3), lift: t ** 3, chart, veil }
  }

  private advance(dt: number): void {
    const inForeignSystem = this.system !== this.home
    if (!this.isOpen && inForeignSystem) {
      this.veil = Math.min(1, this.veil + dt / VEIL_SECONDS)
      if (this.veil === 1) this.system = this.home
      return
    }
    this.veil = Math.max(0, this.veil - dt / (VEIL_SECONDS * 1.6))
    this.lift = MathUtils.clamp(this.lift + (this.isOpen ? dt / OPEN_SECONDS : -dt / CLOSE_SECONDS), 0, 1)
    // On the way up the galaxy follows as soon as the ship is out of sight.
    if (this.isOpen && this.lift < 0.6) return
    const speed = this.isOpen ? ZOOM_SECONDS : CLOSE_SECONDS
    this.zoom = MathUtils.clamp(this.zoom + (this.level === 'galaxy' ? dt / speed : -dt / speed), 0, 1)
  }

  /** Starts right above the star of the system and draws back until all stars fit in. */
  private placeChart(layout: Layout, aspect: number): void {
    const { eye, center } = frameClear(STARS, layout, aspect)
    const { x, y, z } = SYSTEMS[this.system].position
    const u = MathUtils.smootherstep(this.zoom, HANDOVER.from * 0.6, 1)
    const nearness = 0.04 ** (1 - u)
    const away = eye.sub(center).multiplyScalar(nearness)
    this.chartEye.set(x, y, z).lerp(center, (nearness - 0.04) / 0.96).add(away)
  }

  /** Pixels on screen for a point in the system or for a star of the galaxy, depending on the level. Only valid after `update`. */
  project(camera: PerspectiveCamera, viewer: Vector3, { x, y, z }: Vec3): { x: number; y: number } {
    // The system is drawn around a viewer in the origin, only the direction of the camera counts.
    const eye = this.level === 'galaxy' ? this.chartEye : viewer
    point.set(x, y, z).sub(eye).applyQuaternion(turn.copy(camera.quaternion).invert())
    const scale = window.innerHeight / 2 / Math.tan(MathUtils.degToRad(camera.fov / 2)) / -point.z
    return { x: window.innerWidth / 2 + point.x * scale, y: window.innerHeight / 2 - point.y * scale }
  }

  /** Radius of a planet on the map in pixels. */
  sizeOf(camera: PerspectiveCamera, viewer: Vector3, planet: PlanetId): number {
    const { position, radius } = PLANETS[planet]
    const distance = point.set(position.x, position.y, position.z).distanceTo(viewer)
    const magnify = magnifyFor(this.system, layoutFor(camera.aspect))
    return ((radius * magnify) / distance) * (window.innerHeight / 2 / Math.tan(MathUtils.degToRad(camera.fov / 2)))
  }
}

const magnifyFor = (system: SystemId, { magnify }: Layout): number => Math.max(1, (magnify * extentOf(system)) / USUAL_EXTENT)

/** Fills the screen with all points, but keeps them out of the corners where words are. */
function frameClear(spots: readonly Vec3[], { tilt, inset, crowded }: Layout, aspect: number): Frame {
  const first = frame(spots, tilt, inset, aspect)
  const isBelow = { title: false, card: false }
  for (const { x, y } of first.seen) {
    const [across, down] = [(x + 1) / 2, (1 - y) / 2]
    isBelow.title ||= across < TITLE_END.x && down < TITLE_END.y
    isBelow.card ||= across > CARD_START.x && down > CARD_START.y
  }
  if (!isBelow.title && !isBelow.card) return first
  return frame(spots, tilt, { ...inset, top: isBelow.title ? crowded.top : inset.top, right: isBelow.card ? crowded.right : inset.right }, aspect)
}

/** Perspective makes the fit a matter of trying, but it settles quickly. */
const FIT_STEPS = 8

/** Finds the spot from which all points fill the free part of the screen, whatever its shape and their unit. */
function frame(spots: readonly Vec3[], tilt: number, inset: Inset, aspect: number): Frame {
  const tan = Math.tan(MathUtils.degToRad(FOV / 2))
  const sin = Math.sin(MathUtils.degToRad(tilt))
  const cos = Math.cos(MathUtils.degToRad(tilt))
  const eye = new Vector3()
  const center = new Vector3()
  let distance = Math.max(...spots.map(({ x, y, z }) => Math.hypot(x, y, z))) * 2.6
  const look = (): Seen[] => {
    eye.set(0, sin, cos).multiplyScalar(distance).add(center)
    return spots.map(({ x, y, z }) => {
      point.set(x, y, z).sub(eye)
      const depth = -point.y * sin - point.z * cos
      return { x: point.x / (depth * tan * aspect), y: (point.y * cos - point.z * sin) / (depth * tan) }
    })
  }
  for (let step = 0; step < FIT_STEPS; step++) {
    const seen = look()
    const across = fit(seen.map(({ x }) => x), inset.left, inset.right)
    const upwards = fit(seen.map(({ y }) => y), inset.bottom, inset.top)
    center.x += across.shift * distance * tan * aspect
    center.z -= (upwards.shift * distance * tan) / sin
    distance *= Math.max(across.scale, upwards.scale)
  }
  return { seen: look(), eye, center }
}

/** How far points between -1 and 1 have to move and shrink to leave these shares of the screen free. */
function fit(points: readonly number[], before: number, after: number): { shift: number; scale: number } {
  const low = Math.min(...points)
  const high = Math.max(...points)
  return { shift: (low + high) / 2 - (before - after), scale: (high - low) / (2 - 2 * (before + after)) }
}
