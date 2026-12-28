import {
  DynamicDrawUsage,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { NOISE, OUTPUT } from '../glsl.ts'
import { HAZE, HAZE_FUNCTION } from '../haze.ts'

const LIMIT = 64
/** Different clouds on one sheet. */
const SHEET = { columns: 4, rows: 2, size: 256 }
const KINDS = SHEET.columns * SHEET.rows

interface Fire {
  position: Vector3
  velocity: Vector3
  /** Radius once it has spread out. */
  size: number
  /** Below zero until it breaks out. */
  age: number
  seconds: number
  heat: number
  kind: number
  turn: number
  range: number
}

/** Bubbles of fire, painted once. Their noise would be far too slow for every frame. */
function paintBubbles(renderer: WebGLRenderer): WebGLRenderTarget {
  const target = new WebGLRenderTarget(SHEET.columns * SHEET.size, SHEET.rows * SHEET.size, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  })
  const quad = new FullScreenQuad(
    new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        layout(location = 0) out vec4 outColor;
        in vec2 vUv;
        ${NOISE}
        float bubbles(vec3 q) {
          float sum = 0.0, high = 0.5;
          for (int i = 0; i < 6; i++) { sum += high * (1.0 - abs(noise(q)) * 2.0); q = q * 2.05 + 7.3; high *= 0.52; }
          return sum;
        }
        void main() {
          vec2 sheet = vUv * vec2(${SHEET.columns.toFixed(1)}, ${SHEET.rows.toFixed(1)});
          vec2 at = fract(sheet) * 2.0 - 1.0;
          float seed = 1.0 + dot(floor(sheet), vec2(1.0, ${SHEET.columns.toFixed(1)}));
          vec3 p = vec3(at * 1.25, sqrt(max(1.0 - dot(at, at), 0.0)) * 0.8);
          vec3 bend = vec3(noise(p * 1.7 + seed), noise(p * 1.7 + 9.0 + seed), noise(p * 1.7 + 23.0 + seed));
          outColor = vec4(bubbles(p * 1.7 + bend * 0.9 + seed * 17.0), bubbles(p * 5.1 + bend * 1.7 + seed * 7.0), 0.0, 1.0);
        }`,
    }),
  )
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  quad.render(renderer)
  renderer.setRenderTarget(previous)
  quad.material.dispose()
  quad.dispose()
  return target
}

/** Fire that bursts out, cools down to soot and gets lost in the dark. */
export class Fireballs {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private fires: Fire[] = []
  private readonly places: InstancedBufferAttribute
  private readonly moods: InstancedBufferAttribute

  constructor(renderer: WebGLRenderer) {
    const plane = new PlaneGeometry(2, 2)
    const geometry = new InstancedBufferGeometry()
    geometry.index = plane.index
    geometry.setAttribute('position', plane.getAttribute('position'))
    this.places = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4).setUsage(DynamicDrawUsage)
    this.moods = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4).setUsage(DynamicDrawUsage)
    geometry.setAttribute('aPlace', this.places)
    geometry.setAttribute('aMood', this.moods)
    geometry.instanceCount = 0
    this.mesh = new Mesh(geometry, createMaterial(renderer))
    this.mesh.frustumCulled = false
    // Smoke hides what is behind it, but sparks fly in front.
    this.mesh.renderOrder = 8
  }

  /** `delay` in seconds, for fires that break out one after another. */
  add(position: Vector3, velocity: Vector3, size: number, seconds: number, { delay = 0, heat = 1 } = {}): void {
    if (this.fires.length >= LIMIT) this.fires.shift()
    this.fires.push({
      position: position.clone(),
      velocity: velocity.clone(),
      size,
      age: -delay,
      seconds,
      heat,
      kind: Math.floor(Math.random() * KINDS),
      turn: Math.random() * Math.PI * 2,
      range: 0,
    })
  }

  clear(): void {
    this.fires.length = 0
  }

  update(dt: number, eye: Vector3): void {
    this.fires = this.fires.filter((fire) => {
      fire.age += dt
      fire.position.addScaledVector(fire.velocity, dt)
      fire.range = fire.position.distanceToSquared(eye)
      return fire.age < fire.seconds
    })
    // Smoke only blends correctly from the farthest to the closest.
    this.fires.sort((a, b) => b.range - a.range)
    const burning = this.fires.filter(({ age }) => age >= 0)
    for (const [i, { position, size, age, seconds, heat, kind, turn }] of burning.entries()) {
      const life = age / seconds
      this.places.setXYZW(i, position.x, position.y, position.z, size * (0.3 + 0.7 * (1 - (1 - life) ** 4)))
      this.moods.setXYZW(i, life, kind, turn + life * 0.25, heat)
    }
    this.mesh.geometry.instanceCount = burning.length
    this.mesh.visible = burning.length > 0
    this.places.needsUpdate = this.moods.needsUpdate = true
  }
}

const createMaterial = (renderer: WebGLRenderer): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { ...HAZE, uBubbles: { value: paintBubbles(renderer).texture } },
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
    premultipliedAlpha: true,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace, aMood;
      varying vec2 vPoint, vSheet;
      varying vec3 vRay;
      varying vec2 vLife;
      void main() {
        vPoint = position.xy;
        vec2 cell = vec2(mod(aMood.y, ${SHEET.columns.toFixed(1)}), floor(aMood.y / ${SHEET.columns.toFixed(1)}));
        vSheet = (cell + 0.5 + position.xy * 0.496) / vec2(${SHEET.columns.toFixed(1)}, ${SHEET.rows.toFixed(1)});
        vLife = aMood.xw;
        vRay = aPlace.xyz - cameraPosition;
        vec4 view = viewMatrix * vec4(aPlace.xyz, 1.0);
        float c = cos(aMood.z), s = sin(aMood.z);
        view.xy += mat2(c, s, -s, c) * position.xy * aPlace.w;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uBubbles;
      varying vec2 vPoint, vSheet;
      varying vec3 vRay;
      varying vec2 vLife;
      ${HAZE_FUNCTION}
      void main() {
        float r = length(vPoint);
        if (r > 1.0) discard;
        vec2 cloud = texture2D(uBubbles, vSheet).rg;
        float life = vLife.x;
        float reach = r + (0.42 - cloud.r) * 0.95 + (0.4 - cloud.g) * 0.22;
        // Thin places dissolve first.
        float edge = mix(0.62, -0.1, pow(life, 1.7));
        float body = (1.0 - smoothstep(edge - 0.16, edge + 0.06, reach)) * (1.0 - smoothstep(0.72, 1.0, r));
        // Cracks between the bubbles glow, their outside has already cooled down.
        float cracks = pow(clamp(1.0 - cloud.r * 0.95 - cloud.g * 0.25, 0.0, 1.0), 2.2);
        float heat = vLife.y * (2.6 * exp(-life * 12.0) + 0.95 * exp(-life * 2.4));
        float hot = (pow(max(1.0 - reach * 1.9, 0.0), 2.0) * 1.5 + cracks * 1.3 * smoothstep(0.75, 0.1, reach) + 0.16) * heat * body;
        vec3 fire = mix(vec3(1.0, 0.15, 0.02), vec3(1.0, 0.47, 0.14), smoothstep(0.1, 1.1, hot)) * hot * 0.62 + vec3(1.0, 0.76, 0.44) * min(pow(hot, 4.0), 2.0) * 0.22;
        float cover = body * 0.74 * (1.0 - smoothstep(0.6, 1.0, life));
        vec3 color = vec3(0.05, 0.042, 0.04) * (0.5 + cloud.r) * cover + fire * (1.0 - smoothstep(0.7, 1.0, life));
        float far = length(vRay);
        color = mix(color, hazeColor(vRay / far) * cover, hazeAt(far) * 0.8);
        gl_FragColor = vec4(color, cover);
        ${OUTPUT}
      }`,
  })
