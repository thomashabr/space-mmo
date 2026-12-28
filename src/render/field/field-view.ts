import {
  type BufferGeometry,
  DynamicDrawUsage,
  Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  Sphere,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from 'three'
import { ORE_COLORS, PLACE_LOOKS } from '../../content/looks.ts'
import { PLACES } from '../../sim/atlas.ts'
import { cellsAround, FIELD_CELL, rocksInCell } from '../../sim/fields.ts'
import { girthOf, isBroken, poseOf } from '../../sim/rocks.ts'
import { STONES } from '../../sim/stone.ts'
import type { PlaceId, Rock, World } from '../../sim/types.ts'
import type { Quality } from '../quality.ts'
import { RockMaterial } from './rock-material.ts'
import { createRockShapes } from './rock-shapes.ts'
import { createRockTexture } from './rock-texture.ts'
import { type RockLook, Rubble } from './rubble.ts'

const SHAPES = STONES.length
/** Apparent size, as radius over distance, down to which each version of a rock is good enough. */
const LEVELS = [0.5, 0.22, 0.06, 0.016, 0]
const FLOATS = 4

interface Body extends RockLook {
  rock: Rock
  position: Vector3
  girth: number
}

/** All rocks of one shape in one level of detail. */
class Swarm {
  readonly mesh: Mesh
  private readonly geometry = new InstancedBufferGeometry()
  private spheres!: InstancedBufferAttribute
  private spins!: InstancedBufferAttribute
  private looks!: InstancedBufferAttribute
  private capacity = 0
  private count = 0

  constructor(shape: BufferGeometry, material: RockMaterial) {
    this.geometry.index = shape.index
    this.geometry.setAttribute('position', shape.getAttribute('position'))
    this.geometry.setAttribute('normal', shape.getAttribute('normal'))
    this.grow(32)
    this.mesh = new Mesh(this.geometry, material)
    this.mesh.frustumCulled = false
  }

  private grow(capacity: number): void {
    const enlarge = (name: string, old?: InstancedBufferAttribute) => {
      const data = new Float32Array(capacity * FLOATS)
      if (old) data.set(old.array)
      const attribute = new InstancedBufferAttribute(data, FLOATS).setUsage(DynamicDrawUsage)
      this.geometry.setAttribute(name, attribute)
      return attribute as InstancedBufferAttribute
    }
    this.spheres = enlarge('aSphere', this.spheres)
    this.spins = enlarge('aSpin', this.spins)
    this.looks = enlarge('aLook', this.looks)
    this.capacity = capacity
  }

  begin(): void {
    this.count = 0
  }

  add(offset: Vector3, radius: number, { axis, speed, phase, tint }: RockLook, ore: number): void {
    if (this.count === this.capacity) this.grow(this.capacity * 2)
    const i = this.count++
    this.spheres.setXYZW(i, offset.x, offset.y, offset.z, radius)
    this.spins.setXYZW(i, axis.x, axis.y, axis.z, speed)
    this.looks.setXYZW(i, phase, ore, tint, 0)
  }

  end(): void {
    this.mesh.visible = this.count > 0
    this.geometry.instanceCount = this.count
    for (const attribute of [this.spheres, this.spins, this.looks]) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, this.count * FLOATS)
      attribute.needsUpdate = this.count > 0
    }
  }
}

/** The endless field of rocks. The rules know only the closest ones, but the same dice draw all of them. */
export class FieldView {
  readonly group = new Group()
  readonly stone: Texture
  private readonly material: RockMaterial
  private readonly swarms: Swarm[][]
  private readonly reach: number
  private readonly rubble = new Rubble()
  private cells = new Map<string, Body[]>()
  private place: PlaceId | null = null
  private middle = ''
  private readonly frustum = new Frustum()
  private readonly view = new Matrix4()
  private readonly offset = new Vector3()
  private readonly bounds = new Sphere()

  constructor(renderer: WebGLRenderer, quality: Quality) {
    this.reach = quality.fieldReach
    this.stone = createRockTexture(renderer, quality.stoneSize)
    this.material = new RockMaterial(this.stone)
    this.swarms = createRockShapes(SHAPES, quality.rockDetails).map((versions) => versions.map((shape) => new Swarm(shape, this.material)))
    this.group.add(...this.swarms.flat().map(({ mesh }) => mesh))
  }

  /** Forgets everything that was done to the rocks. Call when a new world begins. */
  clear(): void {
    this.place = null
    this.cells.clear()
    this.rubble.clear()
  }

  shatter({ id }: Rock): void {
    for (const bodies of this.cells.values()) {
      const index = bodies.findIndex(({ rock }) => rock.id === id)
      if (index < 0) continue
      const [body] = bodies.splice(index, 1)
      this.rubble.shatter(body.position, body.rock.radius, body, SHAPES)
      return
    }
  }

  /** `center` is where rocks are needed, usually the ship itself. */
  update(world: World, center: Vector3, camera: PerspectiveCamera, time: number, dt: number): void {
    this.gather(world, center)
    this.material.shared.uTime.value = time
    // Measured from the camera, because far from the origin numbers of the graphics card get too coarse.
    this.group.position.copy(camera.position)
    this.group.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const swarm of this.swarms.flat()) swarm.begin()
    for (const bodies of this.cells.values()) {
      for (const body of bodies) {
        const { rock, position, girth } = body
        this.draw(position, girth, body, rock.ore ? 1 - (world.mined[rock.id] ?? 0) / rock.pieces : 0, camera.position)
      }
    }
    this.rubble.update(dt, (position, radius, look) => this.draw(position, radius, look, 0, camera.position))
    for (const swarm of this.swarms.flat()) swarm.end()
  }

  private draw(position: Vector3, fullRadius: number, look: RockLook, ore: number, eye: Vector3): void {
    const range = position.distanceTo(eye)
    if (range > this.reach) return
    this.bounds.set(position, fullRadius * 1.15)
    if (!this.frustum.intersectsSphere(this.bounds)) return
    // Rocks grow out of nothing at the edge of sight instead of popping in.
    const radius = fullRadius * (1 - MathUtils.smoothstep(range, this.reach * 0.86, this.reach))
    const size = radius / Math.max(range, 1)
    this.swarms[look.shape][LEVELS.findIndex((limit) => size >= limit)].add(this.offset.subVectors(position, eye), radius, look, ore)
  }

  private gather(world: World, center: Vector3): void {
    const { place } = world
    const middle = [center.x, center.y, center.z].map((value) => Math.floor(value / FIELD_CELL)).join(' ')
    if (place === this.place && middle === this.middle) return
    if (place !== this.place) {
      this.cells.clear()
      this.rubble.clear()
      const { field } = PLACES[place]
      this.material.dressAs(PLACE_LOOKS[place], ORE_COLORS[field?.ore ?? 'iron'])
    }
    this.place = place
    this.middle = middle
    const cells = new Map<string, Body[]>()
    for (const [x, y, z] of cellsAround(place, center, this.reach)) {
      const key = `${x} ${y} ${z}`
      const bodies = this.cells.get(key) ?? rocksInCell(place, x, y, z).filter((rock) => !isBroken(world, rock)).map(createBody)
      cells.set(key, bodies)
    }
    this.cells = cells
  }
}

function createBody(rock: Rock): Body {
  const { stone, ...pose } = poseOf(rock)
  return { rock, position: new Vector3().copy(rock.position), girth: girthOf(rock), shape: stone, ...pose }
}
