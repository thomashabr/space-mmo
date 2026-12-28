import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, type DataTexture, DoubleSide, Group, InstancedMesh, MathUtils, Matrix4, Quaternion, ShaderMaterial, Vector3 } from 'three'
import { RINGS } from '../../sim/config.ts'
import type { FireRing } from '../../sim/types.ts'
import { OUTPUT } from '../glsl.ts'
import { LIGHT } from '../palette.ts'
import { copyVec, placeBetween } from '../pose.ts'

const LIMIT = 9
/** Seconds a used ring takes to burst. */
const BURST_SECONDS = 0.55
const SEGMENTS = 96
const STEPS = 6

/** Ribbons of fire that make up a ring: from its core outwards, inwards and backwards. Radius and depth at their ends. */
const RIBBONS = [
  { radius: 1.2, back: 0.16 },
  { radius: 0.85, back: 0.1 },
  { radius: 1.05, back: 1.1 },
] as const

const FORWARD = new Vector3(0, 0, -1)
const matrix = new Matrix4()
const turn = new Quaternion()
const course = new Vector3()
const point = new Vector3()
const size = new Vector3()
const strength = new Color()

/** Hoops of fire with a cool film inside. Hot light hurts, cool light helps, as everywhere in the game. */
export class FireRings {
  readonly group = new Group()
  private readonly uTime = { value: 0 }
  private readonly fire: InstancedMesh
  private readonly film: InstancedMesh
  /** When each ring was used up. */
  private readonly spentAt = new Map<number, number>()

  constructor(noise: DataTexture) {
    this.fire = createHoops(createRibbons(), createFireMaterial(noise, this.uTime))
    this.film = createHoops(createDisc(), createFilmMaterial(this.uTime))
    this.group.add(this.fire, this.film)
  }

  update(rings: readonly FireRing[], alpha: number, dt: number): void {
    this.uTime.value += dt
    const time = this.uTime.value
    let count = 0
    for (const ring of rings) {
      if (ring.spent && !this.spentAt.has(ring.id)) this.spentAt.set(ring.id, time)
      const burst = (time - (this.spentAt.get(ring.id) ?? time)) / BURST_SECONDS
      if (count === LIMIT || burst > 1 || ring.radius < 1) continue
      placeBetween(point, ring, alpha)
      turn.setFromUnitVectors(FORWARD, copyVec(course, ring.velocity).normalize())
      matrix.compose(point, turn, size.setScalar(ring.radius * (1 + burst * 0.5)))
      const fading = (1 - burst) ** 2 * MathUtils.smoothstep(RINGS.life - ring.age, 0, 1.2)
      this.fire.setMatrixAt(count, matrix)
      this.fire.setColorAt(count, strength.setRGB(fading, ring.id * 0.137, 0))
      this.film.setMatrixAt(count, matrix)
      this.film.setColorAt(count, strength.setRGB(ring.spent ? 0 : fading, 0, 0))
      count++
    }
    for (const id of this.spentAt.keys()) if (!rings.some((ring) => ring.id === id)) this.spentAt.delete(id)
    for (const mesh of [this.fire, this.film]) {
      mesh.count = count
      mesh.visible = count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}

function createHoops(geometry: BufferGeometry, material: ShaderMaterial): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, LIMIT)
  mesh.setColorAt(0, strength)
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  return mesh
}

/** `aSpot` says how far around the ring a point is, and how far from its core. */
function createRibbons(): BufferGeometry {
  const positions: number[] = []
  const spots: number[] = []
  const indices: number[] = []
  for (const { radius, back } of RIBBONS) {
    const first = spots.length / 2
    for (let i = 0; i <= SEGMENTS; i++) {
      const angle = (i / SEGMENTS) * Math.PI * 2
      for (let k = 0; k <= STEPS; k++) {
        const away = k / STEPS
        const reach = MathUtils.lerp(1, radius, away)
        positions.push(Math.cos(angle) * reach, Math.sin(angle) * reach, back * away)
        spots.push(i / SEGMENTS, away)
        if (i === SEGMENTS || k === STEPS) continue
        const corner = first + i * (STEPS + 1) + k
        const across = corner + STEPS + 1
        indices.push(corner, across, corner + 1, corner + 1, across, across + 1)
      }
    }
  }
  return createShape(positions, spots, indices)
}

/** Here `aSpot` holds the distance from the middle. */
function createDisc(): BufferGeometry {
  const positions = [0, 0, 0]
  const spots = [0, 0]
  const indices: number[] = []
  for (let i = 0; i < SEGMENTS; i++) {
    const angle = (i / SEGMENTS) * Math.PI * 2
    positions.push(Math.cos(angle), Math.sin(angle), 0)
    spots.push(1, 0)
    indices.push(0, i + 1, ((i + 1) % SEGMENTS) + 1)
  }
  return createShape(positions, spots, indices)
}

function createShape(positions: number[], spots: number[], indices: number[]): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('aSpot', new BufferAttribute(new Float32Array(spots), 2))
  return geometry.setIndex(indices)
}

const VERTEX = /* glsl */ `
  attribute vec2 aSpot;
  varying vec2 vSpot;
  varying vec3 vLook;
  varying float vFar;
  void main() {
    vSpot = aSpot;
    vLook = instanceColor;
    vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    // Right in front of the eyes, it must not blind.
    vFar = smoothstep(40.0, 520.0, -view.z);
    gl_Position = projectionMatrix * view;
  }`

const light = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']): ShaderMaterial =>
  new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, vertexShader: VERTEX, fragmentShader })

const createFireMaterial = (noise: DataTexture, uTime: { value: number }): ShaderMaterial =>
  light(
    /* glsl */ `
      uniform float uTime;
      uniform sampler2D uNoise;
      varying vec2 vSpot;
      varying vec3 vLook;
      varying float vFar;
      void main() {
        float away = clamp(vSpot.y, 0.0, 1.0);
        // Whole numbers around the ring, or a seam would show where it closes.
        float slow = texture2D(uNoise, vec2(vSpot.x * 7.0 + vLook.g, away * 0.5 - uTime * 0.5)).r;
        float fast = texture2D(uNoise, vec2(vSpot.x * 15.0 - vLook.g + uTime * 0.13, away * 1.1 - uTime * 1.1)).r;
        float heat = 1.15 - away * 1.5 + (slow * 0.6 + fast * 0.4 - 0.5) * 3.0;
        float fire = smoothstep(0.05, 0.7, heat) * smoothstep(1.0, 0.75, away);
        float core = exp(-away * 13.0);
        vec3 color = mix(vec3(0.6, 0.04, 0.0), vec3(1.0, 0.2, 0.03), smoothstep(0.0, 0.7, fire));
        color = mix(color, vec3(1.0, 0.6, 0.24), smoothstep(0.8, 1.7, heat));
        gl_FragColor = vec4((color * fire * mix(0.7, 1.25, vFar) + vec3(1.0, 0.6, 0.3) * core * mix(0.35, 1.3, vFar)) * vLook.r, 1.0);
        ${OUTPUT}
      }`,
    { uTime, uNoise: { value: noise } },
  )

/** Waves run to the middle and show the way through. */
const createFilmMaterial = (uTime: { value: number }): ShaderMaterial =>
  light(
    /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vSpot;
      varying vec3 vLook;
      void main() {
        float r = vSpot.x;
        float wave = pow(0.5 + 0.5 * sin(r * 21.0 + uTime * 7.0), 9.0);
        float film = (0.05 + 0.2 * wave * smoothstep(0.08, 0.5, r)) * smoothstep(0.92, 0.6, r);
        gl_FragColor = vec4(uColor * film * vLook.r, 1.0);
        ${OUTPUT}
      }`,
    { uTime, uColor: { value: LIGHT.friend } },
  )
