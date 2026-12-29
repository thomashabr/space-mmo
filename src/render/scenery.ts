import { Group, MathUtils, type Quaternion, Vector3 } from 'three'
import { PLACE_LOOKS } from '../content/looks.ts'
import { extentOf, type Solid, solidsOf } from '../sim/solids.ts'
import { isGateOpen } from '../sim/tunnel.ts'
import type { Flotsam, PlaceId, Rock, World } from '../sim/types.ts'
import type { SpriteBatch } from './effects/sprites.ts'
import { Tunnel, type TunnelState } from './effects/tunnel.ts'
import { Warp } from './effects/warp.ts'
import { Curtains } from './field/curtains.ts'
import { Dust } from './field/dust.ts'
import { FieldView } from './field/field-view.ts'
import { Gravel } from './field/gravel.ts'
import { FlotsamView } from './flotsam/flotsam-view.ts'
import type { Quality } from './quality.ts'
import type { Shipyard } from './ships/shipyard.ts'
import { Glare } from './space/sun.ts'
import type { Stage } from './stage.ts'
import { Landmarks } from './structures/landmarks.ts'

/** The ship the player looks from. */
export interface Viewpoint {
  position: Vector3
  /** How much of the view the hull itself covers, in meters. */
  girth: number
  heading: Quaternion
  velocity: Vector3
  /** 0 in normal flight, 1 in the middle of a jump. */
  pace: number
  /** Null for a ship that stays in its system. */
  tunnel: TunnelState | null
}

/** Above this pace everything nearby would only flicker by. */
const BLUR_PACE = 0.7
/** Two suns are the most that anybody can watch at once. */
const MAX_SUNS = 2
const offset = new Vector3()

/** Whatever lies around at a place, together with the glare of the star. */
export class Scenery {
  readonly group = new Group()
  private readonly stage: Stage
  private readonly landmarks: Landmarks
  private readonly field: FieldView
  private readonly flotsam: FlotsamView
  private readonly curtains: Curtains
  private readonly gravel: Gravel
  private readonly dust: Dust
  private readonly warp = new Warp(420)
  private readonly tunnel = new Tunnel()
  private readonly glares = Array.from({ length: MAX_SUNS }, () => ({ glare: new Glare(), blinding: 1 }))
  private place: PlaceId | null = null
  private time = 0

  constructor(stage: Stage, quality: Quality, { structures, finishes }: Shipyard) {
    this.stage = stage
    this.landmarks = new Landmarks(stage, structures, finishes, quality.city)
    this.field = new FieldView(stage.renderer, quality)
    this.flotsam = new FlotsamView(stage.renderer, quality, finishes, (part) => stage.prepare(part))
    this.gravel = new Gravel(quality.gravel, this.field.stone, stage.lighting)
    this.dust = new Dust(quality.dust)
    this.curtains = new Curtains(stage.renderer, quality.curtains)
    this.group.add(
      this.landmarks.group,
      this.field.group,
      this.flotsam.group,
      this.curtains.mesh,
      this.gravel.mesh,
      this.dust.lines,
      this.tunnel.mesh,
      this.warp.lines,
      ...this.glares.map(({ glare }) => glare.mesh),
    )
  }

  /** Everything that was broken is whole again. Call when a new world begins. */
  clear(): void {
    this.field.clear()
    this.flotsam.clear()
  }

  /** Somebody is on the way to another place. */
  prepare(place: PlaceId): void {
    this.landmarks.prepare(place)
    this.field.prepare(place)
    this.flotsam.prepare(place)
  }

  shatter(rock: Rock): void {
    this.field.shatter(rock)
  }

  breakUp(flotsam: Flotsam): void {
    this.flotsam.shatter(flotsam)
  }

  /** `time` is the one of the rules, between two of their steps. */
  update(world: World, from: Viewpoint, time: number, dt: number, sprites: SpriteBatch): void {
    this.time += dt
    const { camera } = this.stage
    const eye = camera.position
    if (world.place !== this.place) {
      this.place = world.place
      this.landmarks.prepare(world.place)
      this.gravel.enter(world.place)
      this.curtains.enter(world.place)
    }
    this.landmarks.work()
    this.field.work()
    this.flotsam.work()
    const blurred = from.pace > BLUR_PACE
    this.field.group.visible = this.flotsam.group.visible = this.landmarks.group.visible = !blurred
    this.curtains.update(eye, 1 - MathUtils.smoothstep(from.pace, 0, BLUR_PACE))
    this.landmarks.update(world.place, isGateOpen(world) ? 1 : world.gate, dt, sprites)
    if (!blurred) {
      this.field.update(world, from.position, camera, this.time, dt)
      this.flotsam.update(world, from.position, camera, time, dt)
    }
    this.gravel.update(eye, this.time)
    this.dust.update(eye, from.velocity, this.stage.space.light.color, PLACE_LOOKS[world.place].dust * (1 - from.pace))
    this.warp.update(from.position, from.heading, from.pace, dt)
    this.tunnel.update(from.position, from.heading, from.tunnel, dt)
    this.updateGlares(world, from, eye, dt)
  }

  /** Suns dazzle only when nothing stands in front of them. */
  private updateGlares(world: World, from: Viewpoint, eye: Vector3, dt: number): void {
    const { suns } = this.stage.space.light
    for (const [i, one] of this.glares.entries()) {
      const sun = suns.at(i)
      one.glare.mesh.visible = sun !== undefined
      if (!sun) continue
      one.blinding = MathUtils.damp(one.blinding, this.opennessOf(sun.towards, world, from, eye), 14, dt)
      one.glare.update(eye, sun, one.blinding * sun.power)
    }
  }

  /** Share of the light of a sun that reaches the lens. */
  private opennessOf(towards: Vector3, world: World, { position, girth, pace, tunnel }: Viewpoint, eye: Vector3): number {
    const { light } = this.stage.space
    let open = light.visible * (1 - (tunnel?.depth ?? 0))
    const cover = (solid: Solid) => {
      // Light shines through wings, feathers and jelly.
      if (solid.yields) return
      offset.copy(solid.position).sub(eye)
      const along = offset.dot(towards)
      if (along <= 0) return
      // From the middle of the solid to the point where the light passes it.
      offset.negate().addScaledVector(towards, along)
      const miss = offset.length()
      if (miss > solid.radius * 1.12 + along * light.size) return
      const radius = extentOf(solid, offset)
      const soft = along * light.size + Math.min(radius, 60) * 0.12
      open *= MathUtils.smoothstep(miss, radius - soft, radius + soft)
    }
    if (pace < BLUR_PACE) for (const solid of solidsOf(world)) cover(solid)
    // From outside the pilot's own hull gets in the way as well.
    if (position.distanceTo(eye) > girth * 1.5) cover({ position, radius: girth * 0.42 })
    return open
  }
}
