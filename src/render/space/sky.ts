import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, type CubeTexture, Group, Mesh, Points, ShaderMaterial, Vector3 } from 'three'
import { SYSTEM_LOOKS } from '../../content/looks.ts'
import { GALAXY_POLE, SYSTEM_IDS, towardsSystem } from '../../sim/atlas.ts'
import type { Vec3 } from '../../sim/math.ts'
import { random } from '../../sim/random.ts'
import type { SystemId } from '../../sim/types.ts'
import { NOISE, OUTPUT } from '../glsl.ts'
import type { Quality } from '../quality.ts'

/** Behind every planet, but still in front of the camera's limit. */
const DISTANCE = 28000
/** From cool to hot, with the share of stars up to that color. */
const STAR_COLORS: readonly (readonly [string, number])[] = [
  ['#ffb27a', 0.12],
  ['#ffd3a6', 0.3],
  ['#fff0dc', 0.55],
  ['#f3f5ff', 0.8],
  ['#bcd2ff', 0.95],
  ['#94b6ff', 1],
]
/** The systems of the map outshine everything else in the sky, even the clouds in front of them. */
const BEACON = { light: 3.4, size: 4.6 }

const toVector = ({ x, y, z }: Vec3): Vector3 => new Vector3(x, y, z)
const POLE = toVector(GALAXY_POLE)

/** Whatever lies far behind a system and never gets closer. It follows the viewer. */
export class Sky {
  readonly group = new Group()
  private readonly stars: Points<BufferGeometry, ShaderMaterial>
  private readonly box: Mesh<BoxGeometry, ShaderMaterial>

  /** Stars keep their size in millimeters on every display, so `pixelRatio` is shared by all skies. */
  constructor(system: SystemId, clouds: CubeTexture, { stars, fineClouds }: Quality, pixelRatio: { value: number }) {
    this.box = createBackdrop(clouds, fineClouds)
    this.stars = createStars(system, clouds, stars, pixelRatio)
    this.group.add(this.box, this.stars)
  }

  dispose(): void {
    for (const { geometry, material } of [this.stars, this.box]) {
      geometry.dispose()
      material.dispose()
    }
  }
}

/** Every system sees other constellations, but always the same ones: pilots learn to recognize their sky. */
function createStars(system: SystemId, clouds: CubeTexture, count: number, pixelRatio: { value: number }): Points<BufferGeometry, ShaderMaterial> {
  const dice = { randomState: 1977 + SYSTEM_IDS.indexOf(system) * 131 }
  const others = SYSTEM_IDS.filter((id) => id !== system)
  const total = count + others.length
  const positions = new Float32Array(total * 3)
  const colors = new Float32Array(total * 3)
  const sizes = new Float32Array(total)
  const direction = new Vector3()
  const palette = STAR_COLORS.map(([color, share]) => ({ color: new Color(color), share }))
  const tint = new Color()
  const put = (i: number, size: number) => {
    direction.multiplyScalar(DISTANCE).toArray(positions, i * 3)
    tint.toArray(colors, i * 3)
    sizes[i] = size
  }
  for (let i = 0; i < count; i++) {
    // Most of the faint ones belong to the band of the galaxy.
    do {
      const y = random(dice) * 2 - 1
      const angle = random(dice) * Math.PI * 2
      direction.set(Math.cos(angle) * Math.sqrt(1 - y * y), y, Math.sin(angle) * Math.sqrt(1 - y * y))
    } while (random(dice) > 0.3 + 0.7 * Math.exp(-((direction.dot(POLE) / 0.22) ** 2)))
    // A few dazzling stars and a sea of barely visible ones, as counted in the real sky.
    const brightness = Math.min(5, 0.05 * Math.max(random(dice), 1e-4) ** -0.72)
    const roll = random(dice)
    const { color } = palette.find(({ share }) => roll <= share) ?? palette[0]
    tint.copy(color).multiplyScalar(Math.min(brightness, 2.2))
    put(i, 0.95 + Math.min(2.1, Math.sqrt(brightness) * 0.95))
  }
  for (const [i, other] of others.entries()) {
    direction.copy(toVector(towardsSystem(system, other)))
    tint.set(SYSTEM_LOOKS[other].light).multiplyScalar(BEACON.light)
    put(count + i, BEACON.size)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('aColor', new BufferAttribute(colors, 3))
  geometry.setAttribute('aSize', new BufferAttribute(sizes, 1))
  const material = new ShaderMaterial({
    uniforms: { uPixelRatio: pixelRatio, uClouds: { value: clouds } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      uniform float uPixelRatio;
      uniform samplerCube uClouds;
      varying vec3 vColor;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // Below two pixels a point would flicker while the ship turns, so it gets darker instead of smaller.
        float size = aSize * uPixelRatio * 1.25;
        gl_PointSize = max(size, 2.0);
        float clear = pow(textureLod(uClouds, position, 1.0).a, 1.3);
        if (aSize > ${(BEACON.size - 0.1).toFixed(1)}) clear = 1.0;
        vColor = aColor * min(1.0, size * size / 4.0) * clear;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float falloff = 1.0 - smoothstep(0.12, 0.5, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vColor * falloff, 1.0);
        ${OUTPUT}
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = -9
  return points
}

/** Painted clouds are soft. Threads finer than a pixel of the painting have to be drawn on the spot. */
const THREADS = /* glsl */ `
  vec3 ray = normalize(vRay);
  vec3 warp = vec3(noise(ray * 7.0), noise(ray * 7.0 + 31.0), noise(ray * 7.0 + 77.0)) * 0.6;
  vec3 q = ray * 13.0 + warp * 1.7;
  float threads = 0.0, high = 0.55;
  for (int i = 0; i < 5; i++) {
    threads += high * noise(q);
    q = q * 2.07 + 11.3 + threads * 0.6;
    high *= 0.58;
  }
  sky.rgb *= max(0.3, 1.0 + threads * 1.5 * smoothstep(0.02, 0.5, 1.0 - sky.a));
`

function createBackdrop(clouds: CubeTexture, isFine: boolean): Mesh<BoxGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    uniforms: { uClouds: { value: clouds } },
    side: BackSide,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform samplerCube uClouds;
      varying vec3 vRay;
      ${NOISE}
      void main() {
        vec4 sky = textureCube(uClouds, vRay);
        ${isFine ? THREADS : ''}
        gl_FragColor = vec4(sky.rgb, 1.0);
        ${OUTPUT}
      }`,
  })
  const box = new Mesh(new BoxGeometry(100, 100, 100), material)
  box.frustumCulled = false
  box.renderOrder = -10
  return box
}
