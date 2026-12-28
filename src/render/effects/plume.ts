import { AdditiveBlending, type Color, CylinderGeometry, DoubleSide, Mesh, ShaderMaterial, type Vector3 } from 'three'
import { OUTPUT } from '../glsl.ts'

const GEOMETRY = new CylinderGeometry(1, 1, 1, 24, 12, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)

export interface FlameStyle {
  color: Color
  /** How far the flame reaches compared to an ordinary engine. */
  length: number
  /** How clearly the gas breaks into a string of bright spots, 0 to 1. */
  diamonds: number
}

export const flameOf = (color: Color, length = 1, diamonds = 0.28): FlameStyle => ({ color, length, diamonds })

/** Exhaust behind one nozzle. Longer and whiter the harder the engine works. */
export class Plume {
  readonly mesh: Mesh
  private readonly uniforms
  private readonly material: ShaderMaterial

  constructor(nozzle: Vector3, radius: number, { color, length, diamonds }: FlameStyle) {
    this.uniforms = {
      uColor: { value: color },
      uRadius: { value: radius },
      uLength: { value: length },
      uDiamonds: { value: diamonds },
      uPower: { value: 0 },
      uTime: { value: Math.random() * 10 },
    }
    this.material = new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uRadius, uLength, uPower;
        varying float vAlong;
        varying vec3 vNormal;
        varying vec3 vToEye;
        void main() {
          vAlong = position.z;
          float narrow = mix(1.0, 0.12, pow(vAlong, 0.75));
          vec3 shaped = vec3(position.xy * uRadius * narrow, vAlong * uRadius * uLength * mix(3.0, 15.0, uPower));
          vec4 view = modelViewMatrix * vec4(shaped, 1.0);
          vNormal = normalMatrix * vec3(normal.xy, 0.0);
          vToEye = -view.xyz;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uLength, uDiamonds, uPower, uTime;
        varying float vAlong;
        varying vec3 vNormal;
        varying vec3 vToEye;
        void main() {
          // Soft towards the silhouette, as if looking through less gas there.
          float depth = pow(abs(dot(normalize(vNormal), normalize(vToEye))), 1.7);
          // On the edge of a triangle seen from the side the value may overshoot by a lot. Powers of
          // negative numbers are black dots, and those of large ones flood the whole picture with light.
          float left = clamp(1.0 - vAlong, 0.0, 1.0);
          float fade = pow(left, 1.8);
          // The spots keep their distance, so a longer flame has more of them.
          float pulses = 1.0 - uDiamonds + uDiamonds * sin(vAlong * uLength * 34.0 - uTime * 46.0) * uPower;
          float strength = depth * fade * pulses * mix(0.35, 1.25, uPower);
          vec3 color = mix(uColor, vec3(1.0), pow(left, 7.0) * 0.8);
          gl_FragColor = vec4(color * strength, 1.0);
          ${OUTPUT}
        }`,
    })
    this.mesh = new Mesh(GEOMETRY, this.material)
    this.mesh.position.copy(nozzle)
    this.mesh.renderOrder = 8
  }

  /** `power` runs from 0 for an idling engine to 1 for a full boost. */
  update(power: number, dt: number): void {
    this.uniforms.uPower.value = power
    this.uniforms.uTime.value += dt
  }

  dispose(): void {
    this.material.dispose()
  }
}
