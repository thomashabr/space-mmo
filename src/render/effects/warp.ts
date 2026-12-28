import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, LineSegments, MathUtils, type Quaternion, ShaderMaterial, type Vector3 } from 'three'
import { OUTPUT } from '../glsl.ts'

const LENGTH = 1800
const COLOR = '#bcd4ff'

/** Light smeared into lines while a ship crosses the system. */
export class Warp {
  readonly lines: LineSegments
  private readonly uniforms = {
    uTravel: { value: 0 },
    uPace: { value: 0 },
    uColor: { value: new Color(COLOR) },
  }

  constructor(count: number) {
    const positions = new Float32Array(count * 2 * 3)
    const ends = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      // Nothing flies through the ship itself.
      const reach = MathUtils.lerp(26, 420, Math.random() ** 1.6)
      const start = [Math.cos(angle) * reach, Math.sin(angle) * reach, Math.random()]
      positions.set([...start, ...start], i * 6)
      ends[i * 2 + 1] = 1
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('aEnd', new BufferAttribute(ends, 1))
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aEnd;
        uniform float uTravel, uPace;
        varying float vFade;
        void main() {
          const float reach = ${LENGTH.toFixed(1)};
          float z = fract(position.z + uTravel) * reach - reach * 0.72;
          float own = fract(position.z * 57.0);
          vFade = (1.0 - aEnd) * smoothstep(-reach * 0.72, -reach * 0.35, z) * (0.25 + own);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, z - aEnd * uPace * (90.0 + own * 260.0), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uPace;
        varying float vFade;
        void main() {
          gl_FragColor = vec4(uColor * vFade * uPace * 0.55, 1.0);
          ${OUTPUT}
        }`,
    })
    this.lines = new LineSegments(geometry, material)
    this.lines.frustumCulled = false
  }

  /** `pace` 0 is normal flight, 1 the middle of a jump. */
  update(ship: Vector3, heading: Quaternion, pace: number, dt: number): void {
    this.lines.visible = pace > 0.01
    this.lines.position.copy(ship)
    this.lines.quaternion.copy(heading)
    this.uniforms.uPace.value = pace
    this.uniforms.uTravel.value = (this.uniforms.uTravel.value + dt * pace * 2.4) % 1
  }
}
