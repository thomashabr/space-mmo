import {
  Color,
  HalfFloatType,
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  ShaderMaterial,
  type Texture,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { PLANET_LOOKS } from '../../content/looks.ts'
import type { PlanetId } from '../../sim/types.ts'
import { groundShader, heightShader, RELIEF_SHADER } from './surfaces.ts'

/** Everything a planet wears. The second texture holds slopes, gloss and glow. */
export interface PlanetMaps {
  ground: Texture
  relief: Texture
  dispose(): void
}

interface Pass {
  target: WebGLRenderTarget
  quad: FullScreenQuad
  material: ShaderMaterial
}

/** A detailed map is painted in this many strips, one per frame, so that the picture never stops. */
const STRIPS = 24
/** Small maps are done quickly enough to be painted in one go. */
const SMALL = 512

/** One planet in the making. */
export class PaintJob {
  readonly planet: PlanetId
  private readonly renderer: WebGLRenderer
  private readonly passes: Pass[]
  private readonly heights: WebGLRenderTarget
  private readonly strips: number
  private pass = 0
  private strip = 0

  constructor(renderer: WebGLRenderer, planet: PlanetId, width: number) {
    this.renderer = renderer
    this.planet = planet
    this.strips = width > SMALL ? STRIPS : 1
    const { surface, palette, seed } = PLANET_LOOKS[planet]
    const uniforms = {
      uPalette: { value: palette.map((color) => new Color(color)) },
      uSeed: { value: seed },
    }
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    const lasting = { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, anisotropy }
    this.heights = createTarget(width, { type: HalfFloatType })
    this.passes = [
      createPass(createTarget(width, lasting), groundShader(surface), uniforms),
      createPass(this.heights, heightShader(surface), uniforms),
      createPass(createTarget(width, lasting), RELIEF_SHADER, {
        uHeights: { value: this.heights.texture },
        uTexel: { value: new Vector2(1 / width, 2 / width) },
      }),
    ]
  }

  get done(): boolean {
    return this.pass === this.passes.length
  }

  /** Paints one more strip. */
  work(): void {
    if (this.done) return
    const { renderer } = this
    const previous = renderer.getRenderTarget()
    const clears = renderer.autoClear
    renderer.autoClear = false
    this.paintStrip()
    renderer.autoClear = clears
    renderer.setRenderTarget(previous)
    if (this.done) this.cleanUp()
  }

  /** Can be worn from the start, but stays dark until the job is done. */
  get maps(): PlanetMaps {
    const [ground, , relief] = this.passes
    return {
      ground: ground.target.texture,
      relief: relief.target.texture,
      dispose: () => {
        ground.target.dispose()
        relief.target.dispose()
      },
    }
  }

  /** The planet is not needed after all. */
  abandon(): void {
    this.cleanUp()
    for (const { target } of this.passes) target.dispose()
  }

  private cleanUp(): void {
    this.heights.dispose()
    for (const { quad, material } of this.passes) {
      quad.dispose()
      material.dispose()
    }
  }

  private paintStrip(): void {
    const { target, quad } = this.passes[this.pass]
    const { strips } = this
    const last = this.strip === strips - 1
    const top = Math.round((target.height * this.strip) / strips)
    const bottom = Math.round((target.height * (this.strip + 1)) / strips)
    target.scissorTest = true
    target.scissor.set(0, top, target.width, bottom - top)
    // Smaller versions of the map only make sense once it is complete.
    const wanted = target.texture.generateMipmaps
    target.texture.generateMipmaps = wanted && last
    this.renderer.setRenderTarget(target)
    quad.render(this.renderer)
    this.renderer.setRenderTarget(null)
    target.texture.generateMipmaps = wanted
    this.strip = last ? 0 : this.strip + 1
    if (last) this.pass += 1
  }
}

function createTarget(width: number, options: ConstructorParameters<typeof WebGLRenderTarget>[2]): WebGLRenderTarget {
  return new WebGLRenderTarget(width, width / 2, {
    depthBuffer: false,
    magFilter: LinearFilter,
    minFilter: LinearFilter,
    wrapS: RepeatWrapping,
    ...options,
  })
}

function createPass(target: WebGLRenderTarget, fragmentShader: string, uniforms: Record<string, IUniform>): Pass {
  const material = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader,
  })
  return { target, material, quad: new FullScreenQuad(material) }
}
