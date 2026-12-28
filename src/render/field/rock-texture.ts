import {
  HalfFloatType,
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  ShaderMaterial,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { NOISE } from '../glsl.ts'

/** Stone that repeats without a seam: broken faces, cracks and small craters. */
const HEIGHT_SHADER = /* glsl */ `
varying vec2 vUv;
${NOISE}
vec3 dice(ivec2 cell, int period, int layer) {
  return cellVector(ivec3((cell + period * 4) % period, layer));
}
float grain(vec2 p, int period, int layer) {
  p *= float(period);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define KNOT(o) dot(dice(i + ivec2(o), period, layer).xy, f - vec2(o))
  return mix(mix(KNOT(vec2(0, 0)), KNOT(vec2(1, 0)), u.x), mix(KNOT(vec2(0, 1)), KNOT(vec2(1, 1)), u.x), u.y);
}
float layers(vec2 p, int period, int layer) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 6; i++) {
    sum += amplitude * grain(p, period, layer + i);
    period *= 2;
    amplitude *= 0.52;
  }
  return sum;
}
float pits(vec2 p, int period, int layer, float share) {
  p *= float(period);
  ivec2 cell = ivec2(floor(p));
  float height = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = cell + ivec2(x, y);
    vec3 d = dice(c, period, layer) * 0.5 + 0.5;
    if (fract(d.z * 7.3) > share) continue;
    float size = mix(0.16, 0.48, d.x * d.x);
    float r = distance(p, vec2(c) + 0.25 + d.yz * 0.5) / size;
    height += (r < 1.0 ? (r * r - 1.0) * 0.7 : 0.0) * size + exp(-pow((r - 1.0) * 4.5, 2.0)) * 0.24 * size;
  }
  return height;
}
void main() {
  vec2 bend = vec2(layers(vUv, 4, 1), layers(vUv, 4, 11)) * 0.09;
  float broad = layers(vUv + bend, 4, 21);
  float crest = 1.0 - abs(layers(vUv + bend * 1.6, 6, 31)) * 2.6;
  float fine = layers(vUv, 24, 41);
  // Steps of broken stone, softened by dust.
  float terrace = broad * 7.0;
  float steps = (floor(terrace) + smoothstep(0.25, 0.75, fract(terrace))) / 7.0;
  float crack = 1.0 - smoothstep(0.0, 0.035, abs(layers(vUv + bend, 5, 51)));
  float height = mix(broad, steps, 0.45) * 0.9 + crest * 0.22 + fine * 0.13 + pits(vUv, 7, 61, 0.5) * 0.42 + pits(vUv, 19, 62, 0.6) * 0.2 - crack * 0.12;
  gl_FragColor = vec4(height, layers(vUv + bend, 8, 71), crack, 1.0);
}
`

const FINISH_SHADER = /* glsl */ `
uniform sampler2D uHeights;
uniform float uTexel;
varying vec2 vUv;
void main() {
  vec4 here = texture2D(uHeights, vUv);
  float x = texture2D(uHeights, vUv + vec2(uTexel, 0.0)).r - texture2D(uHeights, vUv - vec2(uTexel, 0.0)).r;
  float y = texture2D(uHeights, vUv + vec2(0.0, uTexel)).r - texture2D(uHeights, vUv - vec2(0.0, uTexel)).r;
  vec2 slope = vec2(x, y) / (uTexel * 2.0) * 0.055;
  // Everything below its surroundings lies in shade and gathers dust.
  float around = textureLod(uHeights, vUv, 5.0).r * 0.6 + textureLod(uHeights, vUv, 3.0).r * 0.4;
  float open = clamp(0.62 + (here.r - around) * 2.4 - here.b * 0.25, 0.0, 1.0);
  gl_FragColor = vec4(clamp(slope * 0.5 + 0.5, 0.0, 1.0), open, clamp(here.g + 0.5, 0.0, 1.0));
}
`

function paint(renderer: WebGLRenderer, target: WebGLRenderTarget, fragmentShader: string, uniforms: Record<string, IUniform>): void {
  const material = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader,
  })
  const quad = new FullScreenQuad(material)
  renderer.setRenderTarget(target)
  quad.render(renderer)
  renderer.setRenderTarget(null)
  quad.dispose()
  material.dispose()
}

/** Slopes in red and green, openness to light in blue and shades of color in alpha. */
export function createRockTexture(renderer: WebGLRenderer, size: number): Texture {
  const tiling = {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
  }
  const heights = new WebGLRenderTarget(size, size, { ...tiling, type: HalfFloatType })
  const target = new WebGLRenderTarget(size, size, { ...tiling, anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()) })
  paint(renderer, heights, HEIGHT_SHADER, {})
  paint(renderer, target, FINISH_SHADER, { uHeights: { value: heights.texture }, uTexel: { value: 1 / size } })
  heights.dispose()
  return target.texture
}
