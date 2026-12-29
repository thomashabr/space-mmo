import { Color, Frustum, Group, MathUtils, Matrix4, type Object3D, type PerspectiveCamera, Quaternion, Sphere, Vector3, type WebGLRenderer } from 'three'
import { FLOTSAM_COLORS } from '../../content/looks.ts'
import { cellAt, cellsAround } from '../../sim/cells.ts'
import { isGone } from '../../sim/flotsam/breaking.ts'
import { flotsamInCell, thingsAt, whereabouts } from '../../sim/flotsam/index.ts'
import { teethOf, TEETH } from '../../sim/flotsam/wheels.ts'
import { quatFromRotationVector, scale } from '../../sim/math.ts'
import type { Flotsam, FlotsamKind, PlaceId, World } from '../../sim/types.ts'
import { Errands } from '../errands.ts'
import { HAZE } from '../haze.ts'
import { copyQuat, copyVec } from '../pose.ts'
import type { Quality } from '../quality.ts'
import type { Finishes } from '../ships/finish/finishes.ts'
import { ShadeJob } from '../ships/finish/occlusion.ts'
import { createDice } from '../ships/kit/dice.ts'
import { Breakage } from './breakage.ts'
import { Copies, type Wearer } from './copies.ts'
import { fracture } from './fracture.ts'
import type { FlotsamModel } from './model.ts'
import { CLOCK } from './surface.ts'
import { TAIL_BOUNDS, Tails } from './tails.ts'
import { FlotsamYard, variantsOf } from './yard.ts'

/** Apparent size, as radius over distance, from which something is worth a closer look, and below which nobody sees it. */
const CLOSE = 0.05
const TINY = 0.0032
/** Shading something takes 72 looks from all sides. */
const VIEWS_PER_FRAME = 18
/** Pieces of whatever breaks. Porcelain is generous with them. */
const PIECES = 9
const SHARDS = 15
/** How suddenly things burst, compared to a crate. */
const PACES: Partial<Record<FlotsamKind, number>> = { jelly: 0.5, manta: 0.45, feather: 0.4, dandelion: 0.5, hulk: 0.5, comet: 0.6, fuel: 2.6, teacup: 1.3, plate: 1.4, teapot: 1.1 }
/** Seconds between two flashes of a lamp. Lamps of everything else shine all the time. */
const BLINKS: Partial<Record<FlotsamKind, number>> = { fuel: 1.6, pod: 2.4, satellite: 3.1 }

/** All that was made from one drawing. */
interface Herd {
  model: FlotsamModel
  near: Copies
  far: Copies
  breakage: Breakage
}

interface Body {
  flotsam: Flotsam
  herd: string
  look: Wearer
}

/** Whatever drifts between the rocks. Everything is found by the same dice as in the rules, only much farther out. */
export class FlotsamView {
  readonly group = new Group()
  private readonly renderer: WebGLRenderer
  private readonly reach: number
  private readonly yard: FlotsamYard
  private readonly compile: (part: Object3D) => Promise<unknown>
  private readonly errands = new Errands()
  /** Null as long as something is still being built. */
  private readonly herds = new Map<string, Herd | null>()
  private readonly tails = new Tails()
  private cells = new Map<string, Body[]>()
  private place: PlaceId | null = null
  private middle = ''
  private time = 0
  private readonly frustum = new Frustum()
  private readonly matrix = new Matrix4()
  private readonly position = new Vector3()
  private readonly offset = new Vector3()
  private readonly inward = new Vector3()
  private readonly toStar = new Vector3()
  private readonly turn = new Quaternion()
  private readonly spin = new Quaternion()
  private readonly scaling = new Vector3()
  private readonly bounds = new Sphere()

  /** `compile` gets the shaders of something ready while the game goes on. */
  constructor(renderer: WebGLRenderer, { flotsamReach }: Quality, finishes: Finishes, compile: (part: Object3D) => Promise<unknown>) {
    this.renderer = renderer
    this.reach = flotsamReach
    this.yard = new FlotsamYard(finishes)
    this.compile = compile
    this.group.add(this.tails.mesh)
  }

  /** Somebody is on the way to another place, so there is time to build whatever drifts there. */
  prepare(place: PlaceId): void {
    for (const kind of thingsAt(place)) for (let variant = 0; variant < variantsOf(kind); variant++) this.order(kind, variant)
  }

  /** Has to be called even while nothing is in sight. */
  work(): void {
    this.errands.work()
  }

  private order(kind: FlotsamKind, variant: number): void {
    const key = `${kind} ${variant}`
    if (this.herds.has(key)) return
    this.herds.set(key, null)
    let shading: { job: ShadeJob; finish: () => FlotsamModel } | null = null
    this.errands.add(() => {
      if (!shading) {
        const { solids, finish } = this.yard.draft(kind, variant)
        if (solids.length === 0) {
          void this.release(key, finish())
          return true
        }
        shading = { job: new ShadeJob(this.renderer, solids, VIEWS_PER_FRAME), finish }
        return false
      }
      const { job, finish } = shading
      job.work()
      if (job.isMeasured) void job.collectLater().then(() => this.release(key, finish()))
      return job.isMeasured
    })
  }

  /** Lets something new join the others as soon as it can be drawn without a hitch. */
  private async release(key: string, model: FlotsamModel): Promise<void> {
    const isChina = key.startsWith('tea') || key.startsWith('plate')
    const near = new Copies(model.parts.map(({ near: geometry, ...part }) => ({ ...part, geometry })), 8)
    const far = new Copies(model.parts.flatMap(({ far: geometry, ...part }) => (geometry ? [{ ...part, geometry }] : [])), 32)
    const breakage = new Breakage(fracture(model, isChina ? SHARDS : PIECES, createDice(key.length * 31)))
    const group = new Group()
    group.add(...near.meshes, ...far.meshes, breakage.group)
    await this.compile(group)
    this.group.add(group)
    this.herds.set(key, { model, near, far, breakage })
  }

  /** Forgets everything that was broken. Call when a new world begins. */
  clear(): void {
    this.place = null
    this.cells.clear()
    this.clearBreakage()
  }

  private clearBreakage(): void {
    for (const herd of this.herds.values()) herd?.breakage.clear()
  }

  shatter({ id }: Flotsam): void {
    for (const bodies of this.cells.values()) {
      const index = bodies.findIndex(({ flotsam }) => flotsam.id === id)
      if (index < 0) continue
      const [{ flotsam, herd: key, look }] = bodies.splice(index, 1)
      const herd = this.herds.get(key)
      if (!herd) return
      this.poseOf(flotsam)
      herd.breakage.add(this.position, this.turn, flotsam.size / herd.model.reach, flotsam.size, PACES[flotsam.thing] ?? 1, look)
      return
    }
  }

  /** `center` is where things are needed, usually the ship itself, and `time` the one of the rules. */
  update(world: World, center: Vector3, camera: PerspectiveCamera, time: number, dt: number): void {
    this.time = CLOCK.uTime.value = time
    this.gather(world, center)
    const eye = camera.position
    // Measured from the camera, because far from the origin numbers of the graphics card get too coarse.
    this.group.position.copy(eye)
    this.group.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const herds = [...this.herds.values()].filter((herd) => herd !== null)
    for (const { near, far } of herds) {
      near.begin()
      far.begin()
    }
    this.tails.begin()
    for (const bodies of this.cells.values()) for (const body of bodies) this.draw(body, eye)
    this.tails.end()
    for (const { near, far, breakage } of herds) {
      near.end()
      far.end()
      breakage.update(dt, eye)
    }
  }

  private draw({ flotsam, herd: key, look }: Body, eye: Vector3): void {
    const herd = this.herds.get(key)
    if (!herd) return
    const { thing, size: fullSize, beat } = flotsam
    copyVec(this.position, whereabouts(flotsam, this.time))
    const range = this.position.distanceTo(eye)
    if (range > this.reach) return
    // Things grow out of nothing at the edge of sight instead of popping in.
    const size = fullSize * (1 - MathUtils.smoothstep(range, this.reach * 0.84, this.reach))
    if (thing === 'comet') this.drawTail(size, beat, eye)
    if (size / Math.max(range, 1) < TINY) return
    this.bounds.set(this.position, size * 1.1)
    if (!this.frustum.intersectsSphere(this.bounds)) return
    this.poseOf(flotsam)
    this.offset.subVectors(this.position, eye)
    this.matrix.compose(this.offset, this.turn, this.scaling.setScalar(size / herd.model.reach))
    const copies = size / Math.max(range, 1) > CLOSE ? herd.near : herd.far
    copies.add(this.matrix, look, this.lampOf(thing, beat))
  }

  private drawTail(size: number, beat: number, eye: Vector3): void {
    const { along, radius } = TAIL_BOUNDS
    // Tails point away from the star, wherever the comet is going.
    this.bounds.center.copy(this.position).addScaledVector(this.toStar.copy(HAZE.uHazeSun.value), -size * along)
    this.bounds.radius = size * radius
    if (this.frustum.intersectsSphere(this.bounds)) this.tails.add(this.offset.subVectors(this.position, eye), size, beat)
  }

  private lampOf(thing: FlotsamKind, beat: number): number {
    const seconds = BLINKS[thing]
    if (!seconds) return 1
    const pulse = Math.max(0, Math.sin((this.time / seconds + beat) * Math.PI * 2))
    return 0.12 + 1.9 * pulse ** 6
  }

  /** Leaves the answer in `position` and `turn`. */
  private poseOf(flotsam: Flotsam): void {
    const { thing, facing, spin } = flotsam
    const { time } = this
    copyVec(this.position, whereabouts(flotsam, time))
    if (thing === 'manta') {
      // Leans into the curve like everybody who flies.
      const inward = this.inward.copy(flotsam.home).sub(this.position).setY(0).normalize()
      const up = this.offset.set(0, 1, 0).addScaledVector(inward, 0.5).normalize()
      const next = copyVec(this.scaling, whereabouts(flotsam, time + 0.5))
      this.turn.setFromRotationMatrix(this.matrix.lookAt(this.position, next, up))
      return
    }
    copyQuat(this.turn, facing).premultiply(copyQuat(this.spin, quatFromRotationVector(scale(spin, time))))
  }

  private gather(world: World, center: Vector3): void {
    const { place } = world
    const middle = cellAt(center).join(' ')
    if (place === this.place && middle === this.middle) return
    if (place !== this.place) {
      this.cells.clear()
      this.clearBreakage()
      this.prepare(place)
    }
    this.place = place
    this.middle = middle
    const cells = new Map<string, Body[]>()
    for (const cell of cellsAround(place, center, this.reach)) {
      const key = cell.join(' ')
      cells.set(key, this.cells.get(key) ?? flotsamInCell(place, cell).filter((one) => !isGone(world, one)).map(createBody))
    }
    this.cells = cells
  }
}

/** The color something wears and breaks up in. */
export function colorOf({ thing, tint }: Pick<Flotsam, 'thing' | 'tint'>): Color {
  const colors = FLOTSAM_COLORS[thing]
  return new Color(colors[Math.floor(tint * colors.length)])
}

function createBody(flotsam: Flotsam): Body {
  const { thing, size, beat, tint } = flotsam
  // Wheels are drawn for a certain number of teeth. Everything else takes turns.
  const variant = thing === 'gear' ? TEETH.findIndex((teeth) => teeth === teethOf(size)) : Math.floor(beat * 97) % variantsOf(thing)
  return { flotsam, herd: `${thing} ${variant}`, look: { color: colorOf(flotsam), beat, tint } }
}
