import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  type Texture,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { SYSTEM_LOOKS } from '../../content/looks.ts'
import { SYSTEM_IDS, SYSTEMS } from '../../sim/atlas.ts'
import { random } from '../../sim/random.ts'
import { NOISE, OUTPUT } from '../glsl.ts'

/** Half the width of the picture in thousands of light years. */
const REACH = 56
/** Keeps the chart away from the front of the camera. */
const UNIT = 300
const SPARKS = 5200
/** Radians between an arm and a circle. */
const PITCH = 0.27

/** How strong the arms are at a point, the same for the picture and for its sparks. */
const ARMS = /* glsl */ `
float armsAt(float r, float angle) {
  float wind = log(max(r, 0.6) / 3.6) / ${Math.tan(PITCH).toFixed(4)};
  float turn = angle - wind;
  float main = pow(0.5 + 0.5 * cos(2.0 * turn), 2.6);
  float side = pow(0.5 + 0.5 * cos(2.0 * turn + 2.7), 6.0);
  return main + side * 0.42;
}
`

const PICTURE = /* glsl */ `
varying vec2 vUv;
${NOISE}
${ARMS}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * ${REACH.toFixed(1)};
  vec3 q = vec3(p / 9.0, 3.0);
  vec2 warp = vec2(fbm(q, 5), fbm(q + 21.0, 5));
  vec2 bent = p + warp * 4.6;
  float r = length(bent);
  float angle = atan(bent.y, bent.x);
  float arms = armsAt(r, angle);
  float disc = exp(-r / 11.5) * 1.35;
  float clouds = fbm(vec3(p / 3.1, 11.0) + warp.xyx, 7);
  float fine = fbm(vec3(p / 0.85, 5.0) + warp.yxy * 2.0, 6);
  float light = disc * (0.26 + arms * (0.95 + clouds * 1.6)) * (1.0 + fine * 0.9);

  // Dust gathers along the inner edge of each arm.
  float lane = armsAt(r * 1.045, angle) * smoothstep(3.0, 7.0, r);
  float dust = smoothstep(0.42, 0.95, lane + clouds * 0.5) * smoothstep(-0.12, 0.3, fbm(vec3(p / 2.2, 31.0) + warp.yxx * 1.5, 7));
  light *= 1.0 - dust * 0.8;

  // The core is a bar of old, warm stars.
  vec2 bar = mat2(cos(0.5), -sin(0.5), sin(0.5), cos(0.5)) * p;
  float core = exp(-length(bar * vec2(0.34, 0.62)) * 1.15) * 1.7 + exp(-length(p) * 1.4) * 2.6;

  float warmth = exp(-r / 8.0);
  vec3 tint = mix(vec3(0.34, 0.56, 1.0), vec3(1.0, 0.72, 0.46), clamp(warmth * 1.3 + dust * 0.3, 0.0, 1.0));
  vec3 color = tint * light + vec3(1.0, 0.77, 0.5) * core * (1.0 - dust * 0.35);
  // Clouds in which new stars are born glow pink.
  float knots = pow(smoothstep(0.16, 0.5, fbm(vec3(p / 1.25, 71.0), 5)), 1.5) * arms * smoothstep(3.0, 8.0, r) * exp(-r / 20.0);
  color += vec3(1.0, 0.16, 0.34) * knots * 2.6;
  color *= 1.0 - smoothstep(0.78, 1.0, length(p) / ${REACH.toFixed(1)});
  gl_FragColor = vec4(sqrt(clamp(color * 0.5, 0.0, 1.0)), 1.0);
}
`

/** The whole galaxy as the map shows it, with every star somebody can fly to. */
export class GalaxyChart {
  readonly group = new Group()
  private readonly renderer: WebGLRenderer
  private readonly size: number
  private readonly fade = { value: 0 }
  private readonly pixelRatio: { value: number }
  private readonly picture: { value: Texture | null } = { value: null }
  private readonly contents = new Group()

  constructor(renderer: WebGLRenderer, size: number, pixelRatio: { value: number }) {
    this.renderer = renderer
    this.size = size
    this.pixelRatio = pixelRatio
    const disc = new Mesh(new PlaneGeometry(REACH * 2, REACH * 2).rotateX(-Math.PI / 2).scale(1, 1, -1), this.createDiscMaterial())
    this.contents.scale.setScalar(UNIT)
    this.contents.add(disc, this.createPoints(...scatterSparks(), 1), this.createPoints(...placeSystems(), 1.9))
    this.group.add(createCurtain(this.fade), this.contents)
    this.group.visible = false
    let order = 40
    this.group.traverse((part) => {
      part.renderOrder = order++
      part.frustumCulled = false
    })
  }

  /** `eye` is in thousands of light years. `fade` 1 covers the system behind the chart completely. */
  update(eye: Vector3, fade: number): void {
    this.group.visible = fade > 0
    if (!this.group.visible) return
    this.picture.value ??= this.paint()
    this.fade.value = fade
    this.contents.position.copy(eye).multiplyScalar(-UNIT)
  }

  /** Nobody needs the picture before the map has been opened that far. */
  private paint(): Texture {
    const target = new WebGLRenderTarget(this.size, this.size, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      anisotropy: 8,
    })
    const material = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: PICTURE,
    })
    const quad = new FullScreenQuad(material)
    const previous = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(target)
    quad.render(this.renderer)
    this.renderer.setRenderTarget(previous)
    quad.dispose()
    material.dispose()
    return target.texture
  }

  private createDiscMaterial(): ShaderMaterial {
    return new ShaderMaterial({
      uniforms: { uPicture: this.picture, uFade: this.fade },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      side: 2,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPicture;
        uniform float uFade;
        varying vec2 vUv;
        void main() {
          vec3 color = texture2D(uPicture, vUv).rgb;
          gl_FragColor = vec4(color * color * 1.05 * uFade, 1.0);
          ${OUTPUT}
        }`,
    })
  }

  private createPoints(positions: Float32Array, colors: Float32Array, sizes: Float32Array, glow: number): Points<BufferGeometry, ShaderMaterial> {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('aColor', new BufferAttribute(colors, 3))
    geometry.setAttribute('aSize', new BufferAttribute(sizes, 1))
    const material = new ShaderMaterial({
      uniforms: { uFade: this.fade, uPixelRatio: this.pixelRatio, uGlow: { value: glow } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        uniform float uPixelRatio;
        varying vec3 vColor;
        void main() {
          vColor = aColor;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = max(aSize * uPixelRatio, 1.6);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFade, uGlow;
        varying vec3 vColor;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float light = uGlow > 1.0 ? exp(-r * r * 60.0) * 3.0 + exp(-r * 5.0) * 0.7 * (1.0 - r) : 1.0 - smoothstep(0.2, 1.0, r);
          gl_FragColor = vec4(vColor * max(light, 0.0) * uFade, 1.0);
          ${OUTPUT}
        }`,
    })
    return new Points(geometry, material)
  }
}

/** Hides the system behind the chart. */
function createCurtain(fade: { value: number }): Mesh {
  const material = new ShaderMaterial({
    uniforms: { uFade: fade },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      void main() { gl_FragColor = vec4(0.0008, 0.0009, 0.0014, uFade); }`,
  })
  return new Mesh(new PlaneGeometry(2, 2), material)
}

type PointData = [positions: Float32Array, colors: Float32Array, sizes: Float32Array]

/** Single stars above and below the disc give the flat picture some depth. */
function scatterSparks(): PointData {
  const dice = { randomState: 4242 }
  const positions = new Float32Array(SPARKS * 3)
  const colors = new Float32Array(SPARKS * 3)
  const sizes = new Float32Array(SPARKS)
  const color = new Color()
  const [cool, warm] = [new Color('#a9c6ff'), new Color('#ffcf9c')]
  for (let i = 0; i < SPARKS; i++) {
    const r = -Math.log(1 - random(dice) * 0.985) * 11
    const arm = random(dice) < 0.5 ? 0 : Math.PI
    const spread = (random(dice) + random(dice) - 1) * 1.1
    const angle = Math.log(Math.max(r, 0.6) / 3.6) / Math.tan(PITCH) + arm + spread
    const height = (random(dice) + random(dice) + random(dice) - 1.5) * (0.5 + 2.6 * Math.exp(-r / 4))
    positions.set([Math.cos(angle) * r, height, Math.sin(angle) * r], i * 3)
    color.lerpColors(cool, warm, Math.min(1, Math.exp(-r / 9) * 1.2 + random(dice) * 0.25)).multiplyScalar(0.08 + random(dice) ** 5 * 0.9)
    color.toArray(colors, i * 3)
    sizes[i] = 1.1 + random(dice) ** 4 * 1.4
  }
  return [positions, colors, sizes]
}

/** Suns that dance around each other stay two suns even from here. In thousands of light years. */
const PAIR_GAP = 0.36

function placeSystems(): PointData {
  const suns = SYSTEM_IDS.flatMap((id) => {
    const { x, y, z } = SYSTEMS[id].position
    const stars = SYSTEM_LOOKS[id].suns
    return stars.map(({ color }, i) => {
      const aside = (i - (stars.length - 1) / 2) * PAIR_GAP * 2
      return { position: [x + aside, y, z + aside * 0.5], color: new Color(color).toArray() }
    })
  })
  return [new Float32Array(suns.flatMap(({ position }) => position)), new Float32Array(suns.flatMap(({ color }) => color)), new Float32Array(suns.length).fill(58)]
}
