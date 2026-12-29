import {
  type BufferGeometry,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  Mesh,
  ShaderMaterial,
  type Texture,
  Vector3,
} from 'three'
import { PLACE_LOOKS } from '../../content/looks.ts'
import { PLACES } from '../../sim/atlas.ts'
import { kindOf } from '../../sim/fields.ts'
import type { PlaceId, StoneKind } from '../../sim/types.ts'
import { OUTPUT } from '../glsl.ts'
import { LIGHTING, type Lighting } from '../lighting.ts'
import { TUMBLE } from './rock-material.ts'
import { shapePebble } from './rock-shapes.ts'

/** Edge of the cube that travels with the camera. Anything leaving on one side returns on the other. */
const BOX = 900
const DETAIL = 3

/** Small stones around the ship. They never hit anything, they only make speed visible. */
export class Gravel {
  readonly mesh: Mesh
  private readonly geometry = new InstancedBufferGeometry()
  private readonly shapes = new Map<StoneKind, BufferGeometry>()
  private readonly count: number
  private readonly uniforms

  constructor(count: number, stone: Texture, lighting: Lighting) {
    this.count = count
    const offsets = new Float32Array(count * 4)
    const spins = new Float32Array(count * 4)
    const axis = new Vector3()
    for (let i = 0; i < count; i++) {
      offsets.set([Math.random(), Math.random(), Math.random(), 0.25 + Math.random() ** 5 * 2.2], i * 4)
      axis.randomDirection()
      spins.set([axis.x, axis.y, axis.z, MathUtils.randFloatSpread(1.6)], i * 4)
    }
    this.geometry.setAttribute('aOffset', new InstancedBufferAttribute(offsets, 4))
    this.geometry.setAttribute('aSpin', new InstancedBufferAttribute(spins, 4))

    this.uniforms = {
      ...lighting.uniforms,
      uTime: { value: 0 },
      uStone: { value: stone },
      uEye: { value: new Vector3() },
      uLight: { value: new Color() },
      uDark: { value: new Color() },
      /** Plane of the field and how far from it stones get rare. */
      uAxis: { value: new Vector3(0, 1, 0) },
      uThickness: { value: 1 },
    }
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aOffset;
        attribute vec4 aSpin;
        uniform float uTime, uThickness;
        uniform vec3 uEye, uAxis;
        varying vec3 vNormal;
        varying vec3 vStone;
        varying float vTint;
        ${TUMBLE}
        void main() {
          const float box = ${BOX.toFixed(1)};
          // The mesh follows the camera, so this is a position relative to the eye.
          vec3 local = mod(aOffset.xyz * box - uEye, box) - box * 0.5;
          vec3 away = abs(local) / (box * 0.5);
          // Stones shrink before they jump to the other side, and thin out away from the field.
          float size = aOffset.w * (1.0 - smoothstep(0.7, 0.98, max(away.x, max(away.y, away.z))));
          size *= 1.0 - smoothstep(0.7, 1.7, abs(dot(uEye + local, uAxis)) / uThickness);
          vec4 spin = vec4(aSpin.xyz, uTime * aSpin.w + aOffset.x * 20.0);
          vNormal = turn(normal, spin);
          vTint = fract(aOffset.y * 17.0);
          vStone = position * 0.16 + vTint;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(local + turn(position, spin) * size, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uStone;
        uniform vec3 uLight, uDark;
        varying vec3 vNormal;
        varying vec3 vStone;
        varying float vTint;
        ${LIGHTING}
        void main() {
          vec4 stone = texture2D(uStone, vStone.xy + vStone.z);
          vec3 n = normalize(vNormal + vec3(stone.rg - 0.5, 0.0) * 1.4);
          gl_FragColor = vec4(mix(uDark, uLight, vTint * 0.4 + stone.a * 0.6) * (0.4 + stone.b * 0.8) * lightOn(n), 1.0);
          ${OUTPUT}
        }`,
    })
    this.mesh = new Mesh(this.geometry, material)
    this.mesh.frustumCulled = false
  }

  /** Small stones are made of the same as the large ones. */
  private takeShape(kind: StoneKind): void {
    const shape = this.shapes.get(kind) ?? shapePebble(kind, DETAIL)
    this.shapes.set(kind, shape)
    this.geometry.index = shape.index
    this.geometry.setAttribute('position', shape.getAttribute('position'))
    this.geometry.setAttribute('normal', shape.getAttribute('normal'))
  }

  enter(place: PlaceId): void {
    const { rock, gravel } = PLACE_LOOKS[place]
    const { field } = PLACES[place]
    this.takeShape(kindOf(field))
    this.mesh.visible = field !== null && gravel > 0
    this.geometry.instanceCount = Math.round(this.count * gravel)
    this.uniforms.uLight.value.set(rock.light)
    this.uniforms.uDark.value.set(rock.dark)
    if (!field) return
    this.uniforms.uAxis.value.set(field.axis.x, field.axis.y, field.axis.z)
    this.uniforms.uThickness.value = field.thickness
  }

  update(eye: Vector3, time: number): void {
    this.uniforms.uTime.value = time
    this.uniforms.uEye.value.copy(eye)
    this.mesh.position.copy(eye)
  }
}
