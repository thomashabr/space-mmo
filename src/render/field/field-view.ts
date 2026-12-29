import { Frustum, Group, MathUtils, Matrix4, type PerspectiveCamera, Sphere, type Texture, Vector3, type WebGLRenderer } from 'three'
import { ORE_COLORS, PLACE_LOOKS } from '../../content/looks.ts'
import { PLACES } from '../../sim/atlas.ts'
import { cellsAround, FIELD_CELL } from '../../sim/cells.ts'
import { kindOf, rocksInCell } from '../../sim/fields.ts'
import { girthOf, isBroken, poseOf } from '../../sim/rocks.ts'
import type { PlaceId, Rock, StoneKind, World } from '../../sim/types.ts'
import type { Quality } from '../quality.ts'
import { Flock } from './flock.ts'
import { RockMaterial } from './rock-material.ts'
import { createRockTexture } from './rock-texture.ts'
import { type RockLook, Rubble } from './rubble.ts'

/** Apparent size, as radius over distance, down to which each version of a rock is good enough. */
const LEVELS = [0.5, 0.22, 0.06, 0.016, 0]

interface Body extends RockLook {
  rock: Rock
  position: Vector3
  girth: number
}

/** The endless field of rocks. The rules know only the closest ones, but the same dice draw all of them. */
export class FieldView {
  readonly group = new Group()
  readonly stone: Texture
  private readonly material: RockMaterial
  private readonly details: Quality['rockDetails']
  private readonly flocks = new Map<StoneKind, Flock>()
  /** Rocks of this place, and those of the next one while they are still being shaped. */
  private flock: Flock
  private next: Flock | null = null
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
    this.details = quality.rockDetails
    this.stone = createRockTexture(renderer, quality.stoneSize)
    this.material = new RockMaterial(this.stone)
    this.flock = this.flockOf('lumps')
    this.flock.finish()
  }

  private flockOf(kind: StoneKind): Flock {
    let flock = this.flocks.get(kind)
    if (!flock) {
      flock = new Flock(kind, this.details, this.material)
      this.flocks.set(kind, flock)
      this.group.add(flock.group)
    }
    return flock
  }

  /** Somebody is on the way to another place, so there is time to shape its rocks. */
  prepare(place: PlaceId): void {
    this.next = this.flockOf(kindOf(PLACES[place].field))
  }

  /** Has to be called even while rocks are out of sight. */
  work(): void {
    this.next?.work()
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
      this.rubble.shatter(body.position, body.rock.radius, body, this.flock.count)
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
    this.flock.begin()
    for (const bodies of this.cells.values()) {
      for (const body of bodies) {
        const { rock, position, girth } = body
        this.draw(position, girth, body, rock.ore ? 1 - (world.mined[rock.id] ?? 0) / rock.pieces : 0, camera.position)
      }
    }
    this.rubble.update(dt, (position, radius, look) => this.draw(position, radius, look, 0, camera.position))
    this.flock.end()
  }

  private draw(position: Vector3, fullRadius: number, look: RockLook, ore: number, eye: Vector3): void {
    const range = position.distanceTo(eye)
    if (range > this.reach) return
    this.bounds.set(position, fullRadius * 1.15)
    if (!this.frustum.intersectsSphere(this.bounds)) return
    // Rocks grow out of nothing at the edge of sight instead of popping in.
    const radius = fullRadius * (1 - MathUtils.smoothstep(range, this.reach * 0.86, this.reach))
    const size = radius / Math.max(range, 1)
    this.flock.add(LEVELS.findIndex((limit) => size >= limit), this.offset.subVectors(position, eye), radius, look, ore)
  }

  private dressFor(place: PlaceId): void {
    const { field } = PLACES[place]
    this.material.dressAs(PLACE_LOOKS[place], ORE_COLORS[field?.ore ?? 'iron'], kindOf(field))
    this.flock.group.visible = false
    this.flock = this.flockOf(kindOf(field))
    this.flock.finish()
    this.flock.group.visible = true
    this.next = null
  }

  private gather(world: World, center: Vector3): void {
    const { place } = world
    const middle = [center.x, center.y, center.z].map((value) => Math.floor(value / FIELD_CELL)).join(' ')
    if (place === this.place && middle === this.middle) return
    if (place !== this.place) {
      this.cells.clear()
      this.rubble.clear()
      this.dressFor(place)
    }
    this.place = place
    this.middle = middle
    if (!PLACES[place].field) return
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
