import { ACESFilmicToneMapping, Color, type Object3D, PCFShadowMap, PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderer } from 'three'
import { type FilmLook, PLACE_LOOKS } from '../content/looks.ts'
import type { PlaceId } from '../sim/types.ts'
import { Darkroom, FILM_SPEED } from './darkroom.ts'
import { Lighting } from './lighting.ts'
import type { Overview } from './map-view.ts'
import type { Quality } from './quality.ts'
import { Space } from './space/index.ts'

/** What the walls of a tunnel throw on a ship. */
const TUNNEL_SHINE = new Color('#6f9be8')
/** Meters from the ship to the light that throws its shadow, and half the width of what it can shade. */
const LIGHT_REACH = 120
const SHADOW_REACH = 30
/** The renderer brightens everything by this much before its own film curve. Phones have no darkroom and use that one. */
const BUILT_IN_SPEED = 1 / 0.6
/** The star still throws its shafts into the picture from this far outside of it. */
const OUTSIDE = 0.35

/**
 * Owns the renderer and three scenes drawn one over the other: the star system
 * in kilometers, the place around the ship in meters and the bridge, which sits
 * right in front of the eye. No single depth buffer could span all of that.
 */
export class Stage {
  readonly renderer: WebGLRenderer
  readonly space: Space
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(60, 1, 1, 30000)
  readonly lighting = new Lighting()
  readonly bridgeScene = new Scene()
  readonly bridgeCamera = new PerspectiveCamera(60, 1, 0.02, 30)

  private readonly quality: Quality
  private readonly darkroom: Darkroom | null
  private film: FilmLook
  private veil = 0
  private resolutionScale = 1
  private readonly star = new Vector2()
  private readonly point = new Vector3()

  constructor(canvas: HTMLCanvasElement, quality: Quality, place: PlaceId) {
    this.quality = quality
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: !quality.postprocessing,
      powerPreference: 'high-performance',
    })
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.autoClear = false
    this.darkroom = quality.postprocessing ? new Darkroom(this.renderer, quality.samples, this.camera.near) : null

    this.space = new Space(this.renderer, quality, place)
    this.space.compile = (part) => void this.compile(part, this.space.camera)
    this.film = PLACE_LOOKS[place].film
    this.lighting.addTo(this.scene)
    if (quality.shadowSize > 0) this.enableShadows(quality.shadowSize)
    this.resize()
  }

  private enableShadows(size: number): void {
    const { star } = this.lighting
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    star.castShadow = true
    star.shadow.mapSize.setScalar(size)
    star.shadow.bias = -0.0005
    star.shadow.normalBias = 0.05
    // Only the player's ship casts a shadow, so the map can hug it closely.
    const { camera } = star.shadow
    camera.left = camera.bottom = -SHADOW_REACH
    camera.right = camera.top = SHADOW_REACH
    camera.near = LIGHT_REACH - SHADOW_REACH * 1.5
    camera.far = LIGHT_REACH + SHADOW_REACH * 1.5
  }

  /** The ship is somewhere else now. */
  enter(place: PlaceId): void {
    this.space.enter(place)
    this.film = PLACE_LOOKS[place].film
  }

  /**
   * Moves the system around the viewer and lights the place accordingly. `viewer`
   * is in kilometers from the star. `depth` says how much a tunnel hides the star.
   */
  lookFrom(viewer: Vector3, ship: Vector3, dt: number, overview: Overview, depth: number): void {
    const { light } = this.space
    this.veil = overview.veil
    this.space.update(viewer, this.camera, dt, overview)
    light.strength *= 1 - depth * 0.7
    light.shine.lerp(TUNNEL_SHINE, depth)
    this.lighting.update(light, ship, LIGHT_REACH)
  }

  setResolutionScale(scale: number): void {
    if (scale === this.resolutionScale) return
    this.resolutionScale = scale
    this.resize()
  }

  resize(): void {
    const width = window.innerWidth
    const height = window.innerHeight
    const byPixels = Math.sqrt(this.quality.maxPixels / (width * height))
    const ratio = Math.min(window.devicePixelRatio, this.quality.maxPixelRatio, byPixels) * this.resolutionScale
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
    this.space.setPixelRatio(ratio)
    this.darkroom?.setSize(width * ratio, height * ratio)
    for (const camera of [this.camera, this.bridgeCamera]) {
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
  }

  /** Prepares all shaders behind the curtain. Otherwise the picture would freeze whenever something appears for the first time. */
  async warmUp(): Promise<void> {
    const scenes: [Object3D, PerspectiveCamera][] = [
      [this.space.scene, this.space.camera],
      [this.scene, this.camera],
      [this.bridgeScene, this.bridgeCamera],
    ]
    await Promise.all(scenes.map(([scene, camera]) => this.compile(scene, camera)))
    this.render(true, 0)
  }

  /** Something new will soon be on screen. */
  prepare(part: Object3D): Promise<Object3D> {
    return this.compile(part, this.camera, this.scene)
  }

  private compile(part: Object3D, camera: PerspectiveCamera, scene?: Scene): Promise<Object3D> {
    // Shaders differ by what they draw into, so the real target has to be in place.
    const previous = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(this.darkroom?.film ?? null)
    const compiled = this.renderer.compileAsync(part, camera, scene)
    this.renderer.setRenderTarget(previous)
    return compiled
  }

  render(showBridge: boolean, dt: number): void {
    const { renderer, darkroom, film, veil } = this
    renderer.toneMappingExposure = (film.exposure * FILM_SPEED * (1 - veil)) / BUILT_IN_SPEED
    renderer.setRenderTarget(darkroom?.film ?? null)
    renderer.clear()
    renderer.render(this.space.scene, this.space.camera)
    renderer.clearDepth()
    renderer.render(this.scene, this.camera)
    if (showBridge) {
      renderer.clearDepth()
      renderer.render(this.bridgeScene, this.bridgeCamera)
    }
    darkroom?.develop(film, this.locateStar(), veil, dt)
  }

  /** Pixels something fills that is as large as it is far away. */
  get pixelsPerWidth(): number {
    const { camera, renderer } = this
    return renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360))
  }

  /** Where the star stands on the picture, null if it is too far outside to matter. */
  private locateStar(): Vector2 | null {
    const { x, y, z } = this.point.copy(this.space.light.toStar).multiplyScalar(1000).add(this.camera.position).project(this.camera)
    this.star.set((x + 1) / 2, (y + 1) / 2)
    const isInFront = z < 1 && Math.max(Math.abs(this.star.x - 0.5), Math.abs(this.star.y - 0.5)) < 0.5 + OUTSIDE
    return isInFront && this.space.light.visible > 0 ? this.star : null
  }
}
