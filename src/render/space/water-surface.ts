import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  type Texture,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { randomBetween } from '../../sim/random.ts'
import { NOISE, OUTPUT } from '../glsl.ts'

/** Kilometers from the plane of the planets up to the surface. */
const HEIGHT = 900
/** Far enough to disappear before anybody sees its edge. */
const REACH = 24000
const FADE = 5400
/** Kilometers covered by one tile of waves. */
const TILE = 1900
/** Beams of light that fall through the surface into the deep. */
const SHAFTS = { count: 34, spread: 6500, length: 2300, lean: new Vector3(-0.3, -1, 0.16).normalize() }
const SHAFT_STEPS = 7
const UP = new Vector3(0, 1, 0)

/** Light that waves bend together: a net of bright lines which repeats without a seam. */
const WEB_SHADER = /* glsl */ `
varying vec2 vUv;
${NOISE}
vec3 dice(ivec2 cell, int period, int layer) {
  return cellVector(ivec3((cell + period * 4) % period, layer));
}
float swell(vec2 p, int period, int layer) {
  p *= float(period);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  #define KNOT(o) dice(i + ivec2(o), period, layer).x
  return mix(mix(KNOT(vec2(0, 0)), KNOT(vec2(1, 0)), u.x), mix(KNOT(vec2(0, 1)), KNOT(vec2(1, 1)), u.x), u.y);
}
float net(vec2 p, int period, int layer) {
  p *= float(period);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 best = vec2(9.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 seed = vec2(x, y) + dice(i + ivec2(x, y), period, layer).xy * 0.44 + 0.5 - f;
    float d = dot(seed, seed);
    if (d < best.x) best = vec2(d, best.x);
    else if (d < best.y) best.y = d;
  }
  return sqrt(best.y) - sqrt(best.x);
}
void main() {
  vec2 bend = vec2(swell(vUv, 6, 1), swell(vUv, 6, 2)) * 0.045 + vec2(swell(vUv, 13, 3), swell(vUv, 13, 4)) * 0.014;
  float broad = net(vUv + bend, 5, 5);
  float fine = net(vUv + bend * 1.7, 11, 6);
  float web = exp(-broad * 9.0) + exp(-fine * 10.0) * 0.45 + exp(-broad * 2.2) * 0.2;
  gl_FragColor = vec4(clamp(web * 0.72, 0.0, 1.0), swell(vUv, 4, 7) * 0.25 + swell(vUv, 9, 8) * 0.15 + 0.5, 0.0, 1.0);
}
`

function paintWeb(renderer: WebGLRenderer, size: number): WebGLRenderTarget {
  const target = new WebGLRenderTarget(size, size, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  })
  const material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: WEB_SHADER,
  })
  const quad = new FullScreenQuad(material)
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  quad.render(renderer)
  renderer.setRenderTarget(previous)
  quad.dispose()
  material.dispose()
  return target
}

const CEILING = /* glsl */ `
uniform sampler2D uWeb;
uniform vec3 uLight, uDeep, uViewer, uToLight;
uniform float uTime, uStrength;
varying vec3 vWorld;
void main() {
  float range = length(vWorld);
  vec3 ray = vWorld / range;
  // Two nets drift through each other. Only where both are bright, light really gathers.
  vec2 q = (vWorld.xz + uViewer.xz) / ${TILE.toFixed(1)};
  float one = texture2D(uWeb, q + uTime * vec2(0.0023, 0.0012)).r;
  float two = texture2D(uWeb, mat2(0.8, 0.6, -0.6, 0.8) * q * 1.27 - uTime * vec2(0.0015, 0.0021)).r;
  float swell = texture2D(uWeb, q * 0.31 + uTime * 0.0004).g;
  float web = min(one, two) * 1.5 + one * two * 0.8;
  // Overhead one looks out through the surface, farther away it only mirrors the deep.
  float towards = max(dot(ray, uToLight), 0.0);
  float glow = 0.19 + pow(towards, 3.0) * 0.34 + pow(towards, 26.0) * 0.75;
  float fade = exp(-range / ${FADE.toFixed(1)}) * smoothstep(0.02, 0.16, abs(ray.y));
  vec3 color = uLight * web * glow * (0.35 + swell * 1.3) + uDeep * (0.05 + swell * 0.16) * (0.4 + glow);
  gl_FragColor = vec4(color * fade * uStrength, 1.0);
  ${OUTPUT}
}
`

function createShafts(uniforms: ShaderMaterial['uniforms']): Mesh<BufferGeometry, ShaderMaterial> {
  const points: number[] = []
  const looks: number[] = []
  const index: number[] = []
  const dice = { randomState: 4711 }
  for (let shaft = 0; shaft < SHAFTS.count; shaft++) {
    const angle = shaft * 2.39996
    const away = Math.sqrt((shaft + 0.5) / SHAFTS.count) * SHAFTS.spread
    const look = [randomBetween(dice, 9, 17) ** 2, randomBetween(dice, 0, Math.PI * 2), randomBetween(dice, 0.4, 1)]
    for (let i = 0; i <= SHAFT_STEPS; i++) {
      for (const edge of [-1, 1]) {
        points.push(Math.cos(angle) * away, i / SHAFT_STEPS, Math.sin(angle) * away)
        looks.push(edge, ...look)
      }
      if (i === SHAFT_STEPS) continue
      const a = (shaft * (SHAFT_STEPS + 1) + i) * 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  geometry.setAttribute('aLook', new BufferAttribute(new Float32Array(looks), 4))
  geometry.setIndex(index)
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aLook;
      uniform vec3 uViewer;
      uniform float uTime;
      varying vec2 vPoint;
      varying float vPower;
      void main() {
        vec3 lean = vec3(${SHAFTS.lean.toArray().map((value) => value.toFixed(4)).join(', ')});
        vec3 middle = vec3(position.x, ${HEIGHT.toFixed(1)}, position.z) + lean * position.y * ${SHAFTS.length.toFixed(1)} - uViewer;
        // The strip always shows its full width to the viewer, who is the origin.
        vec3 across = normalize(cross(lean, normalize(middle)) + 1e-5);
        vPoint = vec2(aLook.x, position.y);
        // Waves open and close the gaps through which light falls. Right in front of the eye a shaft would be a wall.
        vPower = aLook.w * (0.55 + 0.45 * sin(uTime * 0.13 + aLook.z)) * smoothstep(250.0, 1100.0, length(middle));
        gl_Position = projectionMatrix * viewMatrix * vec4(middle + across * aLook.x * aLook.y * (1.0 + position.y * 0.7), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight, uDeep;
      uniform float uStrength;
      varying vec2 vPoint;
      varying float vPower;
      void main() {
        float across = exp(-vPoint.x * vPoint.x * 5.0) * (1.0 - smoothstep(0.6, 1.0, abs(vPoint.x)));
        float along = pow(max(1.0 - vPoint.y, 0.0), 1.6) * smoothstep(0.0, 0.05, vPoint.y);
        gl_FragColor = vec4(mix(uDeep, uLight, 0.45) * across * along * vPower * uStrength * 0.1, 1.0);
        ${OUTPUT}
      }`,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = -7
  return mesh
}

/** The planets of this system lie at the bottom of a sea of light. Far above them waves run along its surface. */
export class WaterSurface {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>
  pulse = 0
  private readonly web: WebGLRenderTarget
  private readonly shafts: Mesh<BufferGeometry, ShaderMaterial>
  private readonly viewer = new Vector3()
  private readonly toLight = new Vector3()
  private readonly time = { value: 0 }
  private readonly strength = { value: 1 }

  constructor(renderer: WebGLRenderer, light: Color, deep: Color, size: number) {
    this.web = paintWeb(renderer, size)
    const uniforms = {
      uWeb: { value: this.web.texture },
      uLight: { value: light },
      uDeep: { value: deep },
      uViewer: { value: this.viewer },
      uToLight: { value: this.toLight },
      uTime: this.time,
      uStrength: this.strength,
    }
    const material = new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: CEILING,
    })
    this.mesh = new Mesh(new PlaneGeometry(REACH * 2, REACH * 2).rotateX(Math.PI / 2), material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -8
    this.shafts = createShafts(uniforms)
    this.mesh.add(this.shafts)
  }

  get ripples(): Texture {
    return this.web.texture
  }

  update(viewer: Vector3, time: number, _size: number, lift: number): void {
    this.time.value = time
    this.viewer.copy(viewer)
    this.mesh.position.set(0, HEIGHT - viewer.y, 0)
    // The brightest spot lies above the star, which itself shines from below.
    this.toLight.copy(viewer).multiplyScalar(-0.6 / Math.max(viewer.length(), 1)).add(UP).normalize()
    // The deep swallows light, and the map would drown in it.
    const depth = Math.max(0, HEIGHT - viewer.y)
    this.strength.value = Math.min(1.15, Math.exp((HEIGHT - depth) / 1700)) * (1 - lift * 0.82)
    this.pulse = 0.16 + 0.1 * Math.sin(time * 1.7) + 0.06 * Math.sin(time * 2.9 + 1)
  }

  dispose(): void {
    this.web.dispose()
    for (const { geometry, material } of [this.mesh, this.shafts]) {
      geometry.dispose()
      material.dispose()
    }
  }
}
