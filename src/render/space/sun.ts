import { AdditiveBlending, Color, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three'
import type { SunLook } from '../../content/looks.ts'
import { NOISE, OUTPUT } from '../glsl.ts'

/** Half the width of the picture in radii of the star. Leaves room for the corona. */
const REACH = 7

/** The star itself: a blazing disc with a corona. Its glare in the lens is drawn by `Glare`. */
export class Sun {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>
  /** Kilometers from the middle of the system, which two suns share. */
  readonly position = new Vector3()
  readonly color: Color
  readonly radius: number
  private readonly time = { value: 0 }

  constructor({ color, corona, size }: SunLook, radius: number) {
    this.color = new Color(color)
    this.radius = radius * size
    const material = new ShaderMaterial({
      uniforms: { uColor: { value: this.color }, uCorona: { value: new Color(corona) }, uTime: this.time },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vPoint;
        void main() {
          vPoint = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor, uCorona;
        uniform float uTime;
        varying vec2 vPoint;
        ${NOISE}
        void main() {
          float r = length(vPoint);
          float disc = 1.0 - smoothstep(0.985, 1.015, r);
          float limb = sqrt(max(1.0 - r * r, 0.0));
          vec2 around = vPoint / max(r, 0.001);
          float rays = fbm(vec3(around * 2.6, uTime * 0.03), 4) * 0.8 + fbm(vec3(around * 9.0, uTime * 0.05 + 5.0), 3) * 0.5;
          float corona = pow(max(r, 1.0), -3.9 + rays * 1.2) * (1.0 - smoothstep(4.0, ${REACH.toFixed(1)}, r));
          vec3 color = uColor * disc * (6.0 + limb * 14.0);
          color += mix(uColor, uCorona, smoothstep(1.0, 3.0, r)) * corona * (1.0 - disc) * 1.3;
          gl_FragColor = vec4(color, 1.0);
          ${OUTPUT}
        }`,
    })
    this.mesh = new Mesh(new PlaneGeometry(REACH * 2, REACH * 2), material)
    this.mesh.renderOrder = -5
    this.mesh.frustumCulled = false
  }

  update(viewer: Vector3, time: number, scale: number): void {
    this.time.value = time
    // Two suns that grow on the map have to move apart as well.
    this.mesh.position.copy(this.position).multiplyScalar(scale).sub(viewer)
    this.mesh.scale.setScalar(this.radius * scale)
    this.mesh.lookAt(0, 0, 0)
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

/** Half the width of the glare in tangents of the viewing angle. */
const GLARE_SIZE = 0.62

/**
 * What a bright star does to a lens: a soft bloom and thin spikes. Drawn over
 * the finished picture, because it happens inside the camera.
 */
export class Glare {
  readonly mesh: Mesh
  private readonly strength = { value: 0 }
  private readonly color = { value: new Color() }
  private readonly corona = { value: new Color() }

  constructor() {
    const material = new ShaderMaterial({
      uniforms: { uColor: this.color, uCorona: this.corona, uStrength: this.strength },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vPoint;
        void main() {
          vPoint = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor, uCorona;
        uniform float uStrength;
        varying vec2 vPoint;
        float spike(vec2 p, float angle, float sharpness, float reach) {
          vec2 q = vec2(p.x * cos(angle) + p.y * sin(angle), p.y * cos(angle) - p.x * sin(angle));
          return exp(-abs(q.y) * sharpness) * exp(-abs(q.x) * reach);
        }
        void main() {
          float r = length(vPoint);
          float edge = 1.0 - smoothstep(0.55, 1.0, r);
          float bloom = 0.0028 / (r * r + 0.0028) * 0.5 + exp(-r * 8.0) * 0.1;
          vec3 veil = uCorona * exp(-r * 3.4) * 0.014;
          // Seven blades of an aperture draw fourteen spikes, every second one weaker.
          float spikes = 0.0;
          for (int i = 0; i < 7; i++) {
            float strong = mod(float(i), 2.0);
            spikes += spike(vPoint, float(i) * 0.4487990 + 0.12, 150.0, mix(13.0, 8.0, strong)) * mix(0.18, 0.34, strong);
          }
          gl_FragColor = vec4((uColor * (bloom + spikes) + veil) * edge * uStrength, 1.0);
          ${OUTPUT}
        }`,
    })
    this.mesh = new Mesh(new PlaneGeometry(2, 2), material)
    this.mesh.renderOrder = 20
    this.mesh.frustumCulled = false
  }

  /** `strength` 0 means the star is hidden. The glare sits just in front of the lens. */
  update(eye: Vector3, { towards, color, corona }: { towards: Vector3; color: Color; corona: Color }, strength: number): void {
    this.color.value.copy(color)
    this.corona.value.copy(corona)
    this.strength.value = strength
    this.mesh.visible = strength > 0.004
    this.mesh.position.copy(eye).addScaledVector(towards, 50)
    this.mesh.scale.setScalar(50 * GLARE_SIZE)
    this.mesh.lookAt(eye)
  }
}
