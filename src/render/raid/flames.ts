import { AdditiveBlending, Color, type DataTexture, DoubleSide, InstancedMesh, type Matrix4, PlaneGeometry, ShaderMaterial } from 'three'
import { TONGUES } from '../effects/tongues.ts'
import { OUTPUT } from '../glsl.ts'

const burning = new Color()

/** Tongues of fire around long feathers. One sheet lies behind each of them, so the stone in front keeps its shape. */
export class Flames {
  readonly mesh: InstancedMesh
  private readonly uTime = { value: 0 }

  /** Sheets lie in the plane of a feather, `width` meters to both sides and from `from` to `to` along it. */
  constructor(noise: DataTexture, count: number, { width, from, to }: { width: number; from: number; to: number }) {
    const sheet = new PlaneGeometry(2, 1, 6, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5).scale(width, 1, to - from).translate(0, -4, from)
    const material = new ShaderMaterial({
      uniforms: { uTime: this.uTime, uNoise: { value: noise } },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vSpot;
        varying float vBurn;
        varying float vSeed;
        void main() {
          vSpot = vec2(position.x / ${width.toFixed(1)}, (position.z - ${from.toFixed(1)}) / ${(to - from).toFixed(1)});
          vBurn = instanceColor.r;
          vSeed = float(gl_InstanceID) * 0.371;
          vec3 waving = position;
          float loose = vSpot.y * vSpot.y;
          waving.x += sin(uTime * 2.1 + vSpot.y * 5.0 + vSeed * 9.0) * loose * 16.0;
          waving.y += sin(uTime * 1.7 + vSpot.y * 4.0 + vSeed * 5.0) * loose * 18.0;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(waving, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D uNoise;
        varying vec2 vSpot;
        varying float vBurn;
        varying float vSeed;
        ${TONGUES}
        void main() {
          gl_FragColor = vec4(tongues(vSpot, vSeed, vBurn), 1.0);
          ${OUTPUT}
        }`,
    })
    this.mesh = new InstancedMesh(sheet, material, count)
    this.mesh.setColorAt(0, burning)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 7
  }

  /** `strength` 0 is no fire at all, 1 the usual one. */
  place(index: number, feather: Matrix4, strength: number): void {
    this.mesh.setMatrixAt(index, feather)
    this.mesh.setColorAt(index, burning.setScalar(strength))
  }

  commit(time: number, isBurning: boolean): void {
    this.uTime.value = time
    this.mesh.visible = isBurning
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}
