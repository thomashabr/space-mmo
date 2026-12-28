import {
  AdditiveBlending,
  type DataTexture,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Vector3,
} from 'three'
import { OUTPUT } from '../glsl.ts'

/** Clouds of fire that always face the camera. Many small ones grow together into one blaze. Laid out anew every frame. */
export class Puffs {
  readonly mesh: Mesh
  private readonly uTime = { value: 0 }
  private readonly geometry = new InstancedBufferGeometry()
  /** Middle and radius. */
  private readonly places: InstancedBufferAttribute
  /** Heat and a number that makes every cloud different. */
  private readonly looks: InstancedBufferAttribute
  private readonly capacity: number
  private count = 0

  constructor(noise: DataTexture, capacity: number) {
    this.capacity = capacity
    const quad = new PlaneGeometry(2, 2)
    this.geometry.index = quad.index
    this.geometry.setAttribute('position', quad.getAttribute('position'))
    this.places = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute
    this.looks = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage) as InstancedBufferAttribute
    this.geometry.setAttribute('aPlace', this.places)
    this.geometry.setAttribute('aLook', this.looks)
    this.mesh = new Mesh(this.geometry, createMaterial(noise, this.uTime))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 7
  }

  begin(): void {
    this.count = 0
  }

  /** `heat` 0 has just gone out, 1 burns well, 2 is almost white. */
  add(position: Vector3, radius: number, heat: number, seed: number): void {
    if (this.count >= this.capacity || heat <= 0) return
    this.places.setXYZW(this.count, position.x, position.y, position.z, radius)
    this.looks.setXY(this.count++, heat, seed)
  }

  end(time: number): void {
    this.uTime.value = time
    this.geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    for (const attribute of [this.places, this.looks]) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, this.count * attribute.itemSize)
      attribute.needsUpdate = true
    }
  }
}

function createMaterial(noise: DataTexture, uTime: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime, uNoise: { value: noise } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace;
      attribute vec2 aLook;
      varying vec2 vPoint;
      varying vec2 vLook;
      varying float vNear;
      void main() {
        vPoint = position.xy;
        vLook = aLook;
        vec4 view = viewMatrix * vec4(aPlace.xyz, 1.0);
        // Nobody wants to fly blind because a cloud touches the camera.
        vNear = smoothstep(0.9, 4.2, -view.z / aPlace.w);
        view.xy += position.xy * aPlace.w;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uNoise;
      varying vec2 vPoint;
      varying vec2 vLook;
      varying float vNear;
      void main() {
        float r = length(vPoint);
        float slow = texture2D(uNoise, vPoint * 0.21 + vec2(vLook.y * 0.37, vLook.y * 0.73 - uTime * 0.16)).r;
        float fast = texture2D(uNoise, vPoint * 0.5 + vec2(vLook.y * 0.91, vLook.y * 0.19 - uTime * 0.42)).r;
        float heat = (1.0 - r * 1.2) * 1.25 + (slow * 0.6 + fast * 0.4 - 0.5) * 3.0 + (vLook.x - 1.0) * 0.9;
        float fire = smoothstep(0.05, 0.75, heat) * smoothstep(1.0, 0.7, r) * vNear;
        vec3 color = mix(vec3(0.5, 0.03, 0.0), vec3(1.0, 0.17, 0.015), smoothstep(0.1, 0.8, fire));
        color = mix(color, vec3(1.0, 0.52, 0.16), smoothstep(0.8, 1.8, heat));
        gl_FragColor = vec4(color * fire * (0.35 + 0.65 * fire) * min(vLook.x, 1.5), 1.0);
        ${OUTPUT}
      }`,
  })
}
