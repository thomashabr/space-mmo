import { Color, MathUtils, type Object3D, PerspectiveCamera, Scene, type Texture, Vector3, type WebGLRenderer } from 'three'
import { PLACE_LOOKS, PLANET_LOOKS, SYSTEM_LOOKS } from '../../content/looks.ts'
import { PLACES, PLANETS, SYSTEMS, systemOf } from '../../sim/atlas.ts'
import type { PlaceId, PlanetId, SystemId } from '../../sim/types.ts'
import { HAZE } from '../haze.ts'
import type { Overview } from '../map-view.ts'
import type { Quality } from '../quality.ts'
import { GalaxyChart } from './galaxy-chart.ts'
import { SystemView } from './system-view.ts'

/** How the system lights whatever flies through it. */
export interface SystemLight {
  toStar: Vector3
  color: Color
  strength: number
  /** Share of the star that no planet covers. */
  visible: number
  /** What the clouds throw back into the shade. */
  fill: Color
  /** Half the angle the star takes up, in radians. */
  size: number
  /** Light reflected by the closest planet. */
  toPlanet: Vector3
  shine: Color
  /** Every sun that dazzles, the strongest first. */
  suns: { towards: Vector3; color: Color; corona: Color; power: number }[]
}

/** How much the haze lights up in front of the star. A black hole would no longer be black behind it. */
const HAZE_GLOW = 0.4
const HAZE_GLOW_OF_HOLE = 0.03
/** How much stronger or weaker light gets where waves have bent it. */
const RIPPLES = 0.85
/** How fast the next system is painted while the ship is on its way. */
const STROKES_PER_SECOND = 60
const offset = new Vector3()
const ahead = new Color()

/**
 * The star system around the viewer in kilometers, drawn behind everything else.
 * The viewer stays in the origin and the system moves around, so planets are
 * exact both from their orbit and from the other end of the system.
 */
export class Space {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(58, 1, 1.5, 400000)
  readonly light: SystemLight = {
    toStar: new Vector3(0, 0, 1),
    color: new Color(),
    strength: 1,
    visible: 1,
    fill: new Color(),
    size: 0,
    toPlanet: new Vector3(0, -1, 0),
    shine: new Color(0),
    suns: [],
  }
  /** Prepares the shaders of something new without stopping the picture. */
  compile: (part: Object3D) => void = () => {}
  private readonly renderer: WebGLRenderer
  private readonly quality: Quality
  private readonly pixelRatio = { value: 1 }
  private readonly chart: GalaxyChart
  private readonly views = new Map<SystemId, SystemView>()
  /** Where the ship is, where it is going and what is on screen. The map may look at a system from afar. */
  private home: SystemId
  private next: SystemId | null = null
  private shown: SystemId
  private time = 0

  constructor(renderer: WebGLRenderer, quality: Quality, place: PlaceId) {
    this.renderer = renderer
    this.quality = quality
    this.home = this.shown = systemOf(place)
    this.chart = new GalaxyChart(renderer, quality.planetSize / 2, this.pixelRatio)
    this.scene.add(this.chart.group)
    this.prepare(place)
    this.enter(place)
  }

  setPixelRatio(ratio: number): void {
    this.pixelRatio.value = ratio
  }

  /** Starts painting a place somebody will soon see. */
  prepare(place: PlaceId): void {
    const system = systemOf(place)
    this.next = system
    const { planet } = PLACES[place]
    if (planet) this.viewOf(system).approach(planet)
  }

  /** The same for a planet somebody flies past. */
  approach(planet: PlanetId): void {
    this.viewOf(this.home).approach(planet)
  }

  /** Paints everything that is still missing at once, behind a curtain. */
  finish(): void {
    for (const view of this.views.values()) view.finish()
  }

  /** The ship is somewhere else now, maybe near another star. */
  enter(place: PlaceId): void {
    this.home = systemOf(place)
    this.next = null
    this.show(this.home)
    this.forget()
    const { density, sudden, most } = PLACE_LOOKS[place].haze
    HAZE.uHaze.value.set(density, sudden, 1, most)
  }

  /** Reflections of the clouds on everything polished. */
  get mirror(): Texture {
    return this.viewOf(this.shown).nebula.mirror
  }

  private show(system: SystemId): void {
    this.shown = system
    this.viewOf(this.shown).finishBasics()
    for (const [id, view] of this.views) view.group.visible = id === this.shown
    const { light, fill } = SYSTEM_LOOKS[this.shown]
    this.light.color.set(light)
    this.light.fill.set(light).multiplyScalar(fill)
    HAZE.tHaze.value = this.viewOf(this.shown).nebula.haze
    HAZE.uHazeLight.value.setFromColor(this.light.color)
    const ripples = this.viewOf(this.shown).wonder?.ripples ?? null
    HAZE.tRipples.value = ripples
    HAZE.uRipples.value.x = ripples ? RIPPLES : 0
    this.light.suns = SYSTEM_LOOKS[this.shown].suns.map(({ color, corona, size }) => ({
      towards: new Vector3(),
      color: new Color(color),
      corona: new Color(corona),
      power: size,
    }))
  }

  /** Light of the star at a place, no matter how far away it is. */
  colorAt(place: PlaceId): Color {
    return ahead.set(SYSTEM_LOOKS[systemOf(place)].light)
  }

  private viewOf(system: SystemId): SystemView {
    let view = this.views.get(system)
    if (!view) {
      this.forget()
      view = new SystemView(this.renderer, system, this.quality, this.pixelRatio)
      view.group.visible = false
      this.views.set(system, view)
      this.scene.add(view.group)
      this.compile(view.group)
    }
    return view
  }

  /** Phones have little memory, so only systems somebody needs right now are kept. */
  private forget(): void {
    for (const [id, view] of this.views) {
      if (id === this.home || id === this.next || id === this.shown) continue
      view.dispose()
      this.views.delete(id)
    }
  }

  /** `viewer` is a position in the system, no matter whether a ship or the map looks from there. */
  update(viewer: Vector3, camera: PerspectiveCamera, dt: number, overview: Overview): void {
    this.time += dt
    if (overview.lift > 0 && overview.system !== this.shown) this.show(overview.system)
    // The way to the next system takes equally long on every device, so slow ones paint more per frame.
    const strokes = MathUtils.clamp(Math.round(dt * STROKES_PER_SECOND), 1, 3)
    for (const view of this.views.values()) for (let i = 0; i < strokes; i++) view.work()
    this.camera.quaternion.copy(camera.quaternion)
    this.camera.fov = camera.fov
    this.camera.aspect = camera.aspect
    this.camera.updateProjectionMatrix()
    const view = this.viewOf(this.shown)
    view.update(viewer, this.time, overview)
    this.chart.update(overview.chart.eye, overview.chart.fade)
    this.measureLight(view, viewer)
    const { x, y, z } = this.light.toStar
    HAZE.uRipples.value.y = this.time
    HAZE.uLens.value.copy(camera.position)
    HAZE.uHazeSun.value.set(x, y, z, (SYSTEM_LOOKS[this.shown].special === 'hole' ? HAZE_GLOW_OF_HOLE : HAZE_GLOW) * this.light.visible)
  }

  private measureLight(view: SystemView, viewer: Vector3): void {
    const { light } = this
    const { planets, starRadius } = SYSTEMS[view.id]
    const distance = Math.max(viewer.length(), starRadius)
    const { pulse = 0, open = 1 } = view.wonder ?? {}
    light.toStar.copy(viewer).multiplyScalar(-1 / distance)
    light.size = Math.asin(Math.min(1, starRadius / distance))
    // Eyes and cameras adapt, so only a hint of the true falloff remains.
    light.strength = MathUtils.clamp((distance / SYSTEM_LOOKS[view.id].reach) ** -0.35, 0.72, 1.6) * (1 + pulse * 0.45)
    light.visible = open
    // The disc around the black hole fills so much of the sky that its light wraps around everything.
    light.toPlanet.copy(light.toStar)
    light.shine.copy(light.color).multiplyScalar(planets.length === 0 ? 0.3 : 0)
    let closest = Infinity
    for (const id of planets) {
      const { position, radius } = PLANETS[id]
      offset.set(position.x - viewer.x, position.y - viewer.y, position.z - viewer.z)
      const range = offset.length()
      const size = Math.asin(Math.min(1, radius / range))
      offset.multiplyScalar(1 / range)
      if (range < distance) {
        const apart = Math.acos(MathUtils.clamp(offset.dot(light.toStar), -1, 1))
        light.visible *= MathUtils.smoothstep(apart, size - light.size, size + light.size)
      }
      if (range / radius > closest) continue
      closest = range / radius
      light.toPlanet.copy(offset)
      // A full disc overhead shines, a thin crescent hardly does.
      const phase = 0.5 - 0.5 * offset.dot(light.toStar)
      light.shine.set(PLANET_LOOKS[id].shine).multiplyScalar(phase * Math.min(1, (radius / range) ** 2 * 6))
    }
    for (const [i, sun] of view.suns.entries()) {
      light.suns[i].towards.copy(sun.position).sub(viewer).normalize()
      light.suns[i].power = SYSTEM_LOOKS[view.id].suns[i].size * (1 + pulse * 0.8)
    }
  }
}
