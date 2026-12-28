import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, LineSegments, ShaderMaterial, Vector3 } from 'three'
import { OUTPUT } from '../glsl.ts'

const BOX = 420

/** Fine dust that stretches into lines with speed. */
export class Dust {
  readonly lines: LineSegments
  private readonly uniforms = {
    uEye: { value: new Vector3() },
    uStretch: { value: new Vector3() },
    uStrength: { value: 0 },
    uColor: { value: new Color() },
  }

  constructor(count: number) {
    const offsets = new Float32Array(count * 2 * 3)
    const ends = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      const offset = [Math.random(), Math.random(), Math.random()]
      offsets.set([...offset, ...offset], i * 6)
      ends[i * 2 + 1] = 1
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(offsets, 3))
    geometry.setAttribute('aEnd', new BufferAttribute(ends, 1))
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aEnd;
        uniform vec3 uEye, uStretch;
        varying float vFade;
        void main() {
          const float box = ${BOX.toFixed(1)};
          vec3 local = mod(position * box - uEye, box) - box * 0.5;
          float reach = length(local) / (box * 0.5);
          vFade = (1.0 - smoothstep(0.55, 1.0, reach)) * smoothstep(0.02, 0.12, reach) * (1.0 - aEnd);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(local + uStretch * aEnd, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uStrength;
        varying float vFade;
        void main() {
          gl_FragColor = vec4(uColor * vFade * uStrength, 1.0);
          ${OUTPUT}
        }`,
    })
    this.lines = new LineSegments(geometry, material)
    this.lines.frustumCulled = false
  }

  /** `light` is the color of the star that shines on the grains, `amount` the share of dust at a place, 0 to 1. */
  update(eye: Vector3, velocity: Vector3, light: Color, amount: number): void {
    const speed = velocity.length()
    this.uniforms.uColor.value.copy(light)
    this.lines.position.copy(eye)
    this.uniforms.uEye.value.copy(eye)
    this.uniforms.uStretch.value.copy(velocity).multiplyScalar(0.05)
    this.uniforms.uStrength.value = (0.035 + Math.min(1, speed / 380) * 0.3) * amount
  }
}
