import { DepthTexture, GLSL3, HalfFloatType, type IUniform, LinearFilter, NoBlending, ShaderMaterial, type Texture, UnsignedIntType, Vector2, type WebGLRenderer, WebGLRenderTarget } from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { FilmLook } from '../content/looks.ts'

// Every picture is exposed on a film first and then developed the way a photographer
// would do it: light glows, bursts through gaps, leaves streaks in the lens and burns
// out softly instead of being cut off.

const VERTEX = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const HEAD = 'layout(location = 0) out highp vec4 outColor;\nin vec2 vUv;\n'

/** Halves a picture. Thirteen samples keep small lights from flickering while they move. */
const HALVE = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uCut;
vec3 at(float x, float y) { return min(texture(tMap, vUv + vec2(x, y) * uTexel).rgb, vec3(24.0)); }
// One dazzling pixel must not outweigh all of its neighbours.
vec4 calm(vec3 c) { float w = 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.35); return vec4(c * w, w); }
void main() {
  vec3 a = at(-2.0, 2.0), b = at(0.0, 2.0), c = at(2.0, 2.0);
  vec3 d = at(-2.0, 0.0), e = at(0.0, 0.0), f = at(2.0, 0.0);
  vec3 g = at(-2.0, -2.0), h = at(0.0, -2.0), i = at(2.0, -2.0);
  vec3 j = at(-1.0, 1.0), k = at(1.0, 1.0), l = at(-1.0, -1.0), m = at(1.0, -1.0);
  vec4 sum = calm((j + k + l + m) * 0.25) * 0.5
    + calm((a + b + d + e) * 0.25) * 0.125 + calm((b + c + e + f) * 0.25) * 0.125
    + calm((d + e + g + h) * 0.25) * 0.125 + calm((e + f + h + i) * 0.25) * 0.125;
  vec3 light = sum.rgb / sum.a;
  if (uCut > 0.0) light *= smoothstep(uCut, uCut * 1.9, max(light.r, max(light.g, light.b)));
  outColor = vec4(light, 1.0);
}
`

const SPREAD = /* glsl */ `
uniform sampler2D tMap, tAdd;
uniform vec2 uTexel;
uniform float uShare;
void main() {
  vec3 sum = texture(tMap, vUv).rgb * 4.0;
  for (int i = 0; i < 4; i++) {
    vec2 side = i < 2 ? vec2(float(i) * 2.0 - 1.0, 0.0) : vec2(0.0, float(i) * 2.0 - 5.0);
    vec2 corner = vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0);
    sum += texture(tMap, vUv + side * uTexel).rgb * 2.0 + texture(tMap, vUv + corner * uTexel).rgb;
  }
  outColor = vec4(texture(tAdd, vUv).rgb + sum / 16.0 * uShare, 1.0);
}
`

/** What shines past everything else: the open sky close to the star. */
const OPEN_SKY = /* glsl */ `
uniform sampler2D tMap, tDepth;
uniform vec2 uStar;
uniform float uAspect;
void main() {
  vec2 d = (vUv - uStar) * vec2(uAspect, 1.0);
  outColor = vec4(min(texture(tMap, vUv).rgb, vec3(2.2)) * step(0.99999, texture(tDepth, vUv).r) * exp(-dot(d, d) * 5.0), 1.0);
}
`

/**
 * Smears that sky away from the star, so whatever stands in front of it leaves a shadow.
 * Every sample lies closer to the star than the one before, always by the same share. The
 * second pass fills the gaps between the samples of the first, so a few look like hundreds.
 */
const SHAFTS = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uStar;
uniform float uReach;
const int STEPS = 14;
void main() {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float share = exp(-uReach * (float(i) + 0.5) / float(STEPS));
    vec2 at = uStar + (vUv - uStar) * share;
    float w = pow(share, 1.5);
    sum += texture(tMap, at).rgb * step(abs(at.x - 0.5), 0.5) * step(abs(at.y - 0.5), 0.5) * w;
    total += w;
  }
  outColor = vec4(sum / total, 1.0);
}
`
const SHAFT_REACH = [2.5, 2.5 / 14] as const

/** The thin horizontal line that bright lamps draw in the lens of a film camera. */
const STREAK = /* glsl */ `
uniform sampler2D tMap;
uniform float uStep;
void main() {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -14; i <= 14; i++) {
    float w = exp(-abs(float(i)) * 0.24);
    vec3 s = min(texture(tMap, vUv + vec2(float(i) * uStep, 0.0)).rgb, vec3(20.0));
    sum += s * smoothstep(2.6, 6.0, max(s.r, max(s.g, s.b))) * w;
    total += w;
  }
  outColor = vec4(sum / total, 1.0);
}
`

const DEVELOP = /* glsl */ `
uniform sampler2D tMap, tDepth, tGlow, tShafts, tStreak;
uniform float uGlow, uShafts, uStreak, uExposure, uSaturation, uContrast, uAspect, uTime, uNear;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 screen(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
/** ACES as fitted by Stephen Hill. */
vec3 film(vec3 c) {
  const mat3 IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = IN * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(OUT * c, 0.0, 1.0);
}
void main() {
  vec3 c = texture(tMap, vUv).rgb;
  // Shafts hang in the dust between the eye and whatever it looks at. In front of the own ship there is hardly any.
  float far = uNear / max(1.0 - texture(tDepth, vUv).r, 1e-6);
  c += texture(tShafts, vUv).rgb * uShafts * (1.0 - exp(-far / 700.0));
  c += texture(tGlow, vUv).rgb * uGlow + texture(tStreak, vUv).rgb * uStreak;
  // Lenses lose light towards their edges.
  c *= uExposure * (1.0 - 0.42 * smoothstep(0.45, 1.15, length((vUv - 0.5) * vec2(uAspect, 1.0))));
  c = film(c);
  float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = screen(clamp(mix(vec3(grey), c, uSaturation), 0.0, 1.0));
  c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
  // Grain. It also hides the steps between the darkest tones a screen has.
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.02 * (1.0 - grey * 0.6);
  outColor = vec4(c, 1.0);
}
`

/** Brings the exposure of the film to what the curve above was drawn for. */
export const FILM_SPEED = 1.35
/** How often the picture is halved for the glow, and how much of every level reaches the next one. */
const LEVELS = 6
const SPREADING = 0.86
/** Light below this does not glow. */
const CUT = 0.9
/** Shafts and streaks are blurry, so a quarter of the resolution is plenty. */
const COARSE = 4

class Step {
  readonly uniforms: Record<string, IUniform>
  private readonly quad: FullScreenQuad
  private readonly renderer: WebGLRenderer

  constructor(renderer: WebGLRenderer, fragment: string, uniforms: Record<string, IUniform>) {
    this.renderer = renderer
    this.uniforms = uniforms
    this.quad = new FullScreenQuad(
      new ShaderMaterial({ glslVersion: GLSL3, uniforms, vertexShader: VERTEX, fragmentShader: HEAD + fragment, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false }),
    )
  }

  draw(target: WebGLRenderTarget | null): void {
    this.renderer.setRenderTarget(target)
    this.quad.render(this.renderer)
  }
}

const soft = (): WebGLRenderTarget => new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })
/** A place for a picture that changes from step to step. */
const map = (): IUniform<Texture | null> => ({ value: null })

export class Darkroom {
  /** Everything has to be drawn on this one before it can be developed. */
  readonly film: WebGLRenderTarget
  private readonly levels: WebGLRenderTarget[]
  private readonly sums: WebGLRenderTarget[]
  /** The open sky, the smear and the smear without steps. */
  private readonly shafts: WebGLRenderTarget[]
  private readonly streaks: WebGLRenderTarget
  private readonly halve: Step
  private readonly spread: Step
  private readonly openSky: Step
  private readonly shaft: Step
  private readonly streak: Step
  private readonly finish: Step
  private time = 0

  /** `near` is the distance from the eye at which the picture begins, in meters. */
  constructor(renderer: WebGLRenderer, samples: number, near: number) {
    this.film = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples, depthTexture: new DepthTexture(1, 1, UnsignedIntType) })
    this.levels = Array.from({ length: LEVELS }, soft)
    this.sums = Array.from({ length: LEVELS - 1 }, soft)
    this.shafts = Array.from({ length: 3 }, soft)
    this.streaks = soft()
    this.halve = new Step(renderer, HALVE, { tMap: map(), uTexel: { value: new Vector2() }, uCut: { value: 0 } })
    this.spread = new Step(renderer, SPREAD, { tMap: map(), tAdd: map(), uTexel: { value: new Vector2() }, uShare: { value: SPREADING } })
    const uStar = { value: new Vector2() }
    this.openSky = new Step(renderer, OPEN_SKY, { tMap: { value: this.levels[0].texture }, tDepth: { value: this.film.depthTexture }, uStar, uAspect: { value: 1 } })
    this.shaft = new Step(renderer, SHAFTS, { tMap: map(), uStar, uReach: { value: 0 } })
    this.streak = new Step(renderer, STREAK, { tMap: { value: this.levels[1].texture }, uStep: { value: 0 } })
    this.finish = new Step(renderer, DEVELOP, {
      tMap: { value: this.film.texture },
      tDepth: { value: this.film.depthTexture },
      tGlow: { value: this.sums[0].texture },
      tShafts: { value: this.shafts[2].texture },
      tStreak: { value: this.streaks.texture },
      uGlow: { value: 0 },
      uShafts: { value: 0 },
      uStreak: { value: 0 },
      uExposure: { value: 1 },
      uSaturation: { value: 1 },
      uContrast: { value: 0 },
      uAspect: { value: 1 },
      uTime: { value: 0 },
      uNear: { value: near },
    })
  }

  /** In pixels. */
  setSize(width: number, height: number): void {
    const [w, h] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))]
    if (this.film.width === w && this.film.height === h) return
    this.film.setSize(w, h)
    const half = (target: WebGLRenderTarget, times: number) => target.setSize(Math.max(1, Math.ceil(w / times)), Math.max(1, Math.ceil(h / times)))
    for (const [i, level] of this.levels.entries()) half(level, 2 ** (i + 1))
    for (const [i, sum] of this.sums.entries()) half(sum, 2 ** (i + 1))
    for (const target of this.shafts) half(target, COARSE)
    half(this.streaks, COARSE)
    this.openSky.uniforms.uAspect.value = this.finish.uniforms.uAspect.value = w / h
    this.streak.uniforms.uStep.value = 9 / w
  }

  /** `star` is its place on the picture from 0 to 1, or null if it is behind the camera. `veil` darkens everything, 1 is black. */
  develop({ exposure, saturation, contrast, glow, shafts, streak }: FilmLook, star: Vector2 | null, veil: number, dt: number): void {
    this.gatherGlow()
    const { uniforms } = this.finish
    uniforms.uShafts.value = star ? shafts : 0
    uniforms.uStreak.value = streak
    if (star && shafts > 0) this.gatherShafts(star)
    if (streak > 0) this.streak.draw(this.streaks)
    this.time += dt
    uniforms.uTime.value = this.time
    uniforms.uGlow.value = glow
    uniforms.uExposure.value = exposure * FILM_SPEED * (1 - veil)
    uniforms.uSaturation.value = saturation
    uniforms.uContrast.value = contrast
    this.finish.draw(null)
  }

  private gatherShafts(star: Vector2): void {
    this.openSky.uniforms.uStar.value.copy(star)
    this.openSky.draw(this.shafts[0])
    for (const [i, reach] of SHAFT_REACH.entries()) {
      this.shaft.uniforms.tMap.value = this.shafts[i].texture
      this.shaft.uniforms.uReach.value = reach
      this.shaft.draw(this.shafts[i + 1])
    }
  }

  private gatherGlow(): void {
    const { halve, spread, levels, sums } = this
    let from = this.film
    for (const [i, level] of levels.entries()) {
      halve.uniforms.tMap.value = from.texture
      halve.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
      // The first level keeps everything, because shafts of light need the faint sky as well.
      halve.uniforms.uCut.value = i === 1 ? CUT : 0
      halve.draw(level)
      from = level
    }
    for (let i = sums.length - 1; i >= 0; i--) {
      spread.uniforms.tMap.value = from.texture
      spread.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
      spread.uniforms.tAdd.value = levels[Math.max(i, 1)].texture
      spread.draw(sums[i])
      from = sums[i]
    }
  }
}
