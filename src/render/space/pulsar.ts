import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector3 } from 'three'
import { OUTPUT } from '../glsl.ts'

/** Seconds of one turn. Both beams sweep by in that time. */
const PERIOD = 3.6
/** Kilometers. */
const LENGTH = 5200
/** Tangent of the half angle of a beam. */
const SPREAD = 0.075
/** The star spins around this axis. Its beams stand almost across, so they keep sweeping over the planets. */
const SPIN = new Vector3(0.16, 1, 0.1).normalize()
const LEAN = 0.13
const STEPS = 24

const side = new Vector3().crossVectors(SPIN, new Vector3(1, 0, 0)).normalize()
const front = new Vector3().crossVectors(side, SPIN)

/** Two beams of light that sweep around a dead star like those of a lighthouse. */
export class Beams {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>
  private readonly axis = new Vector3()
  private readonly center = new Vector3()

  constructor(color: Color) {
    const geometry = new BufferGeometry()
    const points: number[] = []
    const index: number[] = []
    for (const end of [-1, 1]) {
      for (let i = 0; i <= STEPS; i++) for (const edge of [-1, 1]) points.push(edge, (i / STEPS) ** 1.8, end)
    }
    for (let beam = 0; beam < 2; beam++) {
      const first = beam * (STEPS + 1) * 2
      for (let i = 0; i < STEPS; i++) {
        const a = first + i * 2
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
    geometry.setIndex(index)
    const material = new ShaderMaterial({
      uniforms: { uColor: { value: color }, uAxis: { value: this.axis }, uCenter: { value: this.center } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: 2,
      vertexShader: /* glsl */ `
        uniform vec3 uAxis, uCenter;
        varying vec2 vPoint;
        void main() {
          // The viewer is the origin. The strip always shows them its full width.
          vec3 along = uAxis * position.z;
          vec3 middle = uCenter + along * position.y * ${LENGTH.toFixed(1)};
          vec3 across = normalize(cross(along, normalize(middle)) + 1e-5);
          float width = 5.0 + position.y * ${(LENGTH * SPREAD).toFixed(1)};
          vPoint = position.xy;
          gl_Position = projectionMatrix * viewMatrix * vec4(middle + across * position.x * width, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec2 vPoint;
        void main() {
          float across = exp(-vPoint.x * vPoint.x * 9.0) * (1.0 - smoothstep(0.7, 1.0, abs(vPoint.x)));
          float far = clamp(vPoint.y, 0.0, 1.0);
          float along = pow(1.0 - far, 2.2) * 0.32 + exp(-far * 26.0) * 1.5;
          gl_FragColor = vec4(uColor * across * along, 1.0);
          ${OUTPUT}
        }`,
    })
    this.mesh = new Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -6
  }

  /** Returns how directly a beam hits the viewer, 0..1. */
  update(viewer: Vector3, time: number): number {
    const angle = (time / PERIOD) * Math.PI * 2
    this.axis
      .copy(front)
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(side, Math.sin(angle))
      .addScaledVector(SPIN, LEAN)
      .normalize()
    this.center.copy(viewer).negate()
    // Swells and fades gently, a hard flash every other second would hurt the eyes.
    const facing = Math.abs(this.axis.dot(viewer)) / viewer.length()
    return Math.exp(-(((1 - facing) / 0.05) ** 2))
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
