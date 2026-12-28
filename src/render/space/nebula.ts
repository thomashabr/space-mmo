import {
  BackSide,
  BoxGeometry,
  Color,
  CubeCamera,
  type CubeTexture,
  Data3DTexture,
  DataUtils,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoBlending,
  PMREMGenerator,
  Quaternion,
  RedFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector3,
  Vector4,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Glow, NebulaLook } from '../../content/nebulae.ts'

const SIDE = 96
const MOST_GLOWS = 4
let sharedNoise: Data3DTexture | null = null

/** Random numbers in a cube. Reading them is far cheaper than computing noise for every sample. */
function noiseCube(): Data3DTexture {
  if (sharedNoise) return sharedNoise
  let seed = 7
  const data = new Uint16Array(SIDE ** 3)
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647
    data[i] = DataUtils.toHalfFloat(seed / 2147483647)
  }
  const texture = new Data3DTexture(data, SIDE, SIDE, SIDE)
  texture.format = RedFormat
  texture.type = HalfFloatType
  texture.minFilter = texture.magFilter = LinearFilter
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  sharedNoise = texture
  return texture
}

const PAINT = /* glsl */ `
precision highp float;
precision highp sampler3D;
layout(location = 0) out highp vec4 outColor;
in vec2 vUv;
uniform sampler3D tNoise;
uniform vec3 uRight, uUp, uFront, uSeed, uAxis, uGas[3], uDust, uAmbient, uDeep, uGlowColor[${MOST_GLOWS}];
uniform vec4 uGlow[${MOST_GLOWS}];
uniform float uScale, uEmpty, uSoft, uNarrow, uGain, uThickness, uWisps;

float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return texture(tNoise, (i + f + 0.5) / ${SIDE.toFixed(1)}).r;
}
// Every octave is turned, otherwise the grid of the noise would show.
const mat3 TURN = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
float soft(vec3 p, int octaves) {
  float sum = 0.0, share = 0.5, total = 0.0;
  for (int i = 0; i < octaves; i++) { sum += share * noise(p); total += share; p = TURN * p * 2.02 + 3.7; share *= 0.5; }
  return sum / total;
}
/** Round heads with sharp creases between them */
float billows(vec3 p, int octaves) {
  float sum = 0.0, share = 0.5, total = 0.0;
  for (int i = 0; i < octaves; i++) { sum += share * (1.0 - abs(noise(p) * 2.0 - 1.0)); total += share; p = TURN * p * 2.05 + 1.9; share *= 0.56; }
  return sum / total;
}
float threads(vec3 p, int octaves) {
  float sum = 0.0, share = 0.5, total = 0.0, last = 1.0;
  for (int i = 0; i < octaves; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    n *= n * last;
    sum += share * n; total += share * 0.7; last = clamp(n * 1.8, 0.0, 1.0);
    p = TURN * p * 2.1 + 5.3; share *= 0.58;
  }
  return sum / total;
}
float cloudAt(vec3 p, int octaves) {
  vec3 q = p * uScale + uSeed;
  vec3 drift = vec3(soft(q * 0.6 + 11.0, 2), soft(q * 0.6 + 27.0, 2), soft(q * 0.6 + 41.0, 2)) - 0.5;
  q += drift * 1.3;
  float big = soft(q * 0.7, 3);
  float body = mix(billows(q * 1.6 + drift, octaves), threads(q * 1.2 - drift, octaves), uWisps);
  float height = dot(p, uAxis);
  float d = big * 0.5 + body * 0.5 + exp(-height * height * uNarrow) * uGain;
  return smoothstep(uEmpty, uEmpty + uSoft, d);
}
void main() {
  vec2 s = vUv * 2.0 - 1.0;
  vec3 ray = normalize(uFront + uRight * s.x + uUp * s.y);
  vec3 sum = vec3(0.0);
  float clear = 1.0;
  const int STEPS = 40;
  const float NEAR = 1.0, FAR = 2.5;
  float start = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float dt = (FAR - NEAR) / float(STEPS);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ray * (NEAR + (float(i) + start) * dt);
    float d = cloudAt(p, 7);
    if (d < 0.003) continue;
    float hue = soft(p * uScale * 0.55 + uSeed + 60.0, 4);
    vec3 gas = mix(uGas[0], uGas[1], smoothstep(0.42, 0.54, hue));
    gas = mix(gas, uGas[2], smoothstep(0.55, 0.66, hue));
    // Light from everywhere gets lost in hollows. That alone gives the clouds their relief.
    float hollow = cloudAt(p * 0.94, 4);
    vec3 light = uAmbient * (0.35 + 0.65 * (1.0 - hollow)) * (0.55 + 0.9 * hue);
    for (int k = 0; k < ${MOST_GLOWS}; k++) {
      if (uGlow[k].w <= 0.0) continue;
      vec3 to = uGlow[k].xyz - p;
      float far = length(to);
      vec3 way = to / far;
      float between = cloudAt(p + way * 0.05, 5) * 0.7 + cloudAt(p + way * 0.16, 3) + cloudAt(p + way * 0.42, 2) * 1.2;
      light += uGlowColor[k] * uGlow[k].w * (exp(-between * 1.5) + 0.12 * exp(-between * 0.35)) / (0.12 + far * far * 0.55);
    }
    float a = 1.0 - exp(-d * uThickness * dt);
    // The thickest parts are cold dust that swallows light and draws dark lanes.
    float lane = smoothstep(0.52, 0.66, soft(p * uScale * 1.5 + uSeed + 90.0, 5));
    sum += clear * a * light * mix(gas, uDust, lane * 0.85);
    clear *= 1.0 - a;
    if (clear < 0.01) break;
  }
  for (int k = 0; k < ${MOST_GLOWS}; k++) {
    if (uGlow[k].w <= 0.0) continue;
    float near = max(dot(ray, normalize(uGlow[k].xyz)), 0.0);
    sum += uGlowColor[k] * uGlow[k].w * (pow(near, 14.0) * 0.10 + pow(near, 90.0) * 0.22) * (0.25 + 0.75 * clear);
  }
  sum += uDeep * (0.3 + 0.7 * clear);
  outColor = vec4(sum, clear);
}
`

type Axis = readonly [number, number, number]
/** Right, up and front of each picture, in the order and orientation graphics cards expect. */
const FACES: readonly (readonly [Axis, Axis, Axis])[] = [
  [[0, 0, -1], [0, -1, 0], [1, 0, 0]],
  [[0, 0, 1], [0, -1, 0], [-1, 0, 0]],
  [[1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  [[1, 0, 0], [0, -1, 0], [0, 0, 1]],
  [[-1, 0, 0], [0, -1, 0], [0, 0, -1]],
]
/** No single draw may keep a graphics card busy for too long, so each picture is painted in strips. */
const STRIPS = 32

/**
 * Computes the clouds around a system once, strip by strip, so that the next system
 * can get ready during a flight. From then on they are just pictures.
 */
export class NebulaJob {
  private readonly renderer: WebGLRenderer
  private readonly target: WebGLCubeRenderTarget
  private readonly painter: ShaderMaterial
  private readonly quad: FullScreenQuad
  private readonly turn: Quaternion
  private strip = 0
  private soft: WebGLCubeRenderTarget | null = null
  private reflections: { texture: Texture; dispose(): void } | null = null

  /** `toStar` is where the star of the system stands, which decides how the clouds are turned. */
  constructor(renderer: WebGLRenderer, look: NebulaLook, toStar: Vector3, size: number) {
    this.renderer = renderer
    this.turn = new Quaternion().setFromUnitVectors(toStar, new Vector3(...look.star).normalize())
    this.painter = createPainter(look)
    this.quad = new FullScreenQuad(this.painter)
    this.target = new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false })
    this.target.scissorTest = true
  }

  /** Color in every direction. Alpha tells how much starlight comes through. Dark until the job is done. */
  get sky(): CubeTexture {
    return this.target.texture
  }

  /** The same sky out of focus. Whatever is far away fades into it. */
  get haze(): CubeTexture {
    if (!this.soft) throw new Error('The clouds are not painted yet.')
    return this.soft.texture
  }

  /** Reflections for all roughnesses. */
  get mirror(): Texture {
    if (!this.reflections) throw new Error('The clouds are not painted yet.')
    return this.reflections.texture
  }

  get done(): boolean {
    return this.reflections !== null
  }

  /** Paints one more strip. */
  work(): void {
    if (this.done) return
    const { renderer, target, painter, turn, strip } = this
    const face = Math.floor(strip / STRIPS)
    const { uRight, uUp, uFront } = painter.uniforms
    for (const [i, uniform] of [uRight, uUp, uFront].entries()) uniform.value.set(...FACES[face][i]).applyQuaternion(turn)
    const isLast = strip === FACES.length * STRIPS - 1
    const { height } = target
    const previous = renderer.getRenderTarget()
    target.scissor.set(0, ((strip % STRIPS) * height) / STRIPS, height, height / STRIPS)
    // Smaller versions of the picture only make sense once all of it is there.
    target.texture.generateMipmaps = isLast
    renderer.setRenderTarget(target, face)
    this.quad.render(renderer)
    this.strip += 1
    if (isLast) this.finish()
    renderer.setRenderTarget(previous)
  }

  private finish(): void {
    const { renderer, target } = this
    target.scissorTest = false
    this.soft = blur(renderer, target.texture)
    const generator = new PMREMGenerator(renderer)
    this.reflections = generator.fromCubemap(target.texture)
    generator.dispose()
    this.cleanUp()
  }

  private cleanUp(): void {
    this.painter.dispose()
    this.quad.dispose()
  }

  dispose(): void {
    this.cleanUp()
    this.target.dispose()
    this.soft?.dispose()
    this.reflections?.dispose()
  }
}

function createPainter(look: NebulaLook): ShaderMaterial {
  const { gas, dust, ambient, deep, glows, scale, empty, soft, thickness, wisps, belt, seed } = look
  const lights = Array.from({ length: MOST_GLOWS }, (_, i): Glow => glows[i] ?? { at: [0, 1, 0], power: 0, color: '#000000' })
  return new ShaderMaterial({
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    uniforms: {
      tNoise: { value: noiseCube() },
      uRight: { value: new Vector3() },
      uUp: { value: new Vector3() },
      uFront: { value: new Vector3() },
      uSeed: { value: new Vector3(...seed) },
      uAxis: { value: new Vector3(...belt.axis).normalize() },
      uNarrow: { value: belt.narrow },
      uGain: { value: belt.gain },
      uGas: { value: gas.map((tone) => new Color(tone)) },
      uDust: { value: new Color(dust) },
      uAmbient: { value: new Color(ambient) },
      uDeep: { value: new Color(deep) },
      uGlow: { value: lights.map(({ at, power, far = 2 }) => new Vector4(...new Vector3(...at).normalize().multiplyScalar(far).toArray(), power)) },
      uGlowColor: { value: lights.map(({ color }) => new Color(color)) },
      uScale: { value: scale },
      uEmpty: { value: empty },
      uSoft: { value: soft },
      uThickness: { value: thickness },
      uWisps: { value: wisps },
    },
    vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: PAINT,
  })
}

const HAZE_SIZE = 32

function blur(renderer: WebGLRenderer, sky: CubeTexture): WebGLCubeRenderTarget {
  const target = new WebGLCubeRenderTarget(HAZE_SIZE, { type: HalfFloatType, generateMipmaps: false })
  const material = new ShaderMaterial({
    side: BackSide,
    uniforms: { tSky: { value: sky } },
    vertexShader: 'varying vec3 vRay; void main() { vRay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform samplerCube tSky;
      varying vec3 vRay;
      void main() {
        vec3 n = normalize(vRay);
        vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
        vec3 b = cross(n, t);
        vec3 sum = vec3(0.0);
        float total = 0.0;
        for (int i = 0; i < 96; i++) {
          float angle = float(i) * 2.39996;
          float reach = sqrt((float(i) + 0.5) / 96.0) * 0.6;
          float share = exp(-reach * reach * 5.0);
          sum += min(textureLod(tSky, normalize(n + (t * cos(angle) + b * sin(angle)) * reach), 5.0).rgb, vec3(1.5)) * share;
          total += share;
        }
        gl_FragColor = vec4(sum / total, 1.0);
      }`,
  })
  const scene = new Scene()
  const box = new BoxGeometry(10, 10, 10)
  scene.add(new Mesh(box, material))
  new CubeCamera(0.1, 50, target).update(renderer, scene)
  box.dispose()
  material.dispose()
  return target
}
