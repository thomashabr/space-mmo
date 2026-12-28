import { AdditiveBlending, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three'
import { NOISE, OUTPUT } from '../glsl.ts'
import { LIGHT } from '../palette.ts'
import type { SpriteBatch } from './sprites.ts'

/** How much larger than the heart its field is. */
const REACH = 1.3
/** Pulses running from a generator to the heart. */
const PULSES = 3

const course = new Vector3()
const point = new Vector3()

/** The field around the heart of a giant, and the lines that feed it. Whoever wants to break it only has to follow them. */
export class Seal {
  readonly mesh: Mesh
  private readonly uniforms = { uColor: { value: LIGHT.foe }, uTime: { value: 0 }, uStrength: { value: 0 } }

  constructor() {
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vPoint;
        varying float vRim;
        void main() {
          vPoint = position;
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vRim = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uTime, uStrength;
        varying vec3 vPoint;
        varying float vRim;
        ${NOISE}
        void main() {
          float veins = 1.0 - smoothstep(0.0, 0.05, abs(noise(vPoint * 3.4 + vec3(0.0, uTime * 0.35, 0.0))));
          float rim = clamp(vRim, 0.0, 1.0);
          float strength = pow(rim, 2.6) * 0.9 + veins * (0.14 + rim * 0.4) + 0.03;
          gl_FragColor = vec4(uColor * strength * uStrength, 1.0);
          ${OUTPUT}
        }`,
    })
    this.mesh = new Mesh(new SphereGeometry(1, 40, 28), material)
    this.mesh.renderOrder = 7
    this.mesh.visible = false
  }

  /** Without generators the field collapses. `size` is the radius of the heart in meters. */
  update(heart: Vector3 | null, size: number, generators: readonly Vector3[], dt: number, sprites: SpriteBatch): void {
    const { uTime, uStrength } = this.uniforms
    uTime.value += dt
    const wanted = heart && generators.length > 0 ? 1 : 0
    uStrength.value += (wanted - uStrength.value) * (1 - Math.exp(-6 * dt))
    this.mesh.visible = heart !== null && uStrength.value > 0.01
    if (!heart) return
    this.mesh.position.copy(heart)
    this.mesh.scale.setScalar(size * REACH)
    const width = size * 0.09
    for (const generator of generators) {
      course.subVectors(heart, generator)
      const length = course.length()
      course.divideScalar(length)
      sprites.streak(point.copy(generator).addScaledVector(course, length / 2), course, length, width, LIGHT.foe, 0.5)
      for (let i = 0; i < PULSES; i++) {
        const share = (uTime.value * 0.7 + i / PULSES) % 1
        sprites.streak(point.copy(generator).addScaledVector(course, length * share), course, size * 1.5, width * 1.7, LIGHT.foe, 1.7 * Math.sin(share * Math.PI))
      }
    }
  }
}
