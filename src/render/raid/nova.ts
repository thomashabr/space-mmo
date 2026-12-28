import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import { NOVA } from '../../sim/config.ts'
import { SHELTERS } from '../../sim/firebird.ts'
import type { Shelter } from '../../sim/types.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import { OUTPUT } from '../glsl.ts'
import { LIGHT } from '../palette.ts'
import { copyQuat, copyVec } from '../pose.ts'

/** Seconds the flash takes to run through the whole place. */
const WAVE_SECONDS = 1.1
/** Light flying back into him while he charges. */
const INFALLS = 54
const INFALL_REACH = 820
const WHITE_HOT = new Color('#ffe6c4')
const FIRE = new Color('#ff7a34')

/** Half of the width and half of the height of the shade behind a piece of the gate, and how far it reaches. */
const SHADE = { width: 62, height: 212, length: 460 }

const matrix = new Matrix4()
const away = new Vector3()
const long = new Vector3()
const across = new Vector3()
const point = new Vector3()
const turn = new Quaternion()
const strength = new Color()
const LONG = new Vector3(0, 1, 0)

/** The great flash: light gathers in his chest, cool shade shows where to hide, and then everything burns. */
export class Nova {
  readonly group = new Group()
  private readonly wave: Mesh<SphereGeometry, ShaderMaterial>
  private readonly shades: InstancedMesh
  private readonly uTime = { value: 0 }

  constructor() {
    this.wave = new Mesh(new SphereGeometry(1, 48, 32), createWaveMaterial())
    this.wave.frustumCulled = false
    this.wave.renderOrder = 11
    this.shades = new InstancedMesh(createShadeShape(), createShadeMaterial(this.uTime), SHELTERS)
    this.shades.setColorAt(0, strength)
    this.shades.frustumCulled = false
    this.shades.renderOrder = 6
    this.group.add(this.wave, this.shades)
  }

  /** `age` counts from the first spark, null when nothing of it is going on. */
  update(heart: Vector3, shelters: readonly Shelter[], age: number | null, dt: number, sprites: SpriteBatch): void {
    this.uTime.value += dt
    const charge = age === null ? 0 : MathUtils.clamp(age / NOVA.chargeSeconds, 0, 1)
    const burst = age === null ? 0 : (age - NOVA.chargeSeconds) / WAVE_SECONDS
    const isCharging = age !== null && burst < 0
    this.shades.visible = isCharging
    if (isCharging) {
      this.gather(heart, age, charge, sprites)
      this.castShades(heart, shelters, MathUtils.smoothstep(age, 0.2, 1.1))
    }
    this.wave.visible = burst >= 0 && burst < 1 && age !== null
    if (!this.wave.visible) return
    this.wave.position.copy(heart)
    this.wave.scale.setScalar(NOVA.reach * (1 - (1 - burst) ** 2.2) + 30)
    this.wave.material.uniforms.uStrength.value = (1 - burst) ** 1.5
    sprites.glow(heart, MathUtils.lerp(300, 1500, burst), WHITE_HOT, 3 * (1 - burst) ** 2)
  }

  private gather(heart: Vector3, age: number, charge: number, sprites: SpriteBatch): void {
    for (let i = 0; i < INFALLS; i++) {
      // Evenly spread over a ball, each with a rhythm of its own
      const height = 1 - (2 * (i + 0.5)) / INFALLS
      const angle = i * Math.PI * (3 - Math.sqrt(5))
      const flat = Math.sqrt(1 - height * height)
      const phase = (age * (0.55 + charge * 0.9) + i * 0.754878) % 1
      const reach = INFALL_REACH * (1 - phase) ** 1.7 + 24
      away.set(Math.cos(angle) * flat, height, Math.sin(angle) * flat)
      point.copy(heart).addScaledVector(away, reach)
      sprites.streak(point, across.copy(away).negate(), 30 + reach * 0.22, 3.4, FIRE, Math.sin(phase * Math.PI) * (0.5 + charge * 1.6))
    }
    for (let i = 0; i < 3; i++) {
      const phase = (age * (0.42 + charge * 0.5) + i / 3) % 1
      sprites.ring(heart, MathUtils.lerp(760, 40, phase ** 0.7), FIRE, phase * (0.25 + charge * 0.7))
    }
    const flicker = 0.9 + 0.1 * Math.sin(age * 41)
    sprites.glow(heart, 60 + charge ** 2 * 330, FIRE, (0.5 + charge) * flicker)
    sprites.glow(heart, 30 + charge ** 3 * 150, WHITE_HOT, charge * 1.8 * flicker)
  }

  private castShades(heart: Vector3, shelters: readonly Shelter[], strong: number): void {
    shelters.forEach((shelter, i) => {
      copyVec(point, shelter.position)
      away.copy(point).sub(heart).normalize()
      long.copy(LONG).applyQuaternion(copyQuat(turn, shelter.orientation))
      long.addScaledVector(away, -long.dot(away)).normalize()
      matrix.makeBasis(across.crossVectors(long, away), long, away).setPosition(point)
      this.shades.setMatrixAt(i, matrix)
      this.shades.setColorAt(i, strength.setScalar(shelter.standing ? strong : 0))
    })
    this.shades.instanceMatrix.needsUpdate = true
    if (this.shades.instanceColor) this.shades.instanceColor.needsUpdate = true
  }
}

/** A bubble of light. Its wall washes over the camera exactly when it gets there. */
function createWaveMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uStrength: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vToEye;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalMatrix * normal;
        vToEye = -view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uStrength;
      varying vec3 vNormal;
      varying vec3 vToEye;
      void main() {
        float edge = max(1.0 - abs(dot(normalize(vNormal), normalize(vToEye))), 0.0);
        vec3 color = mix(vec3(1.0, 0.36, 0.1), vec3(1.0, 0.82, 0.6), edge);
        gl_FragColor = vec4(color * uStrength * (0.17 + 1.7 * pow(edge, 4.0)), 1.0);
        ${OUTPUT}
      }`,
  })
}

/** A tube around the shade that opens a little with distance, along the Z axis. */
function createShadeShape(): BufferGeometry {
  const source = new CylinderGeometry(1.42, 1, 1, 40, 8, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)
  const position = source.getAttribute('position')
  const along = new Float32Array(position.count)
  for (let i = 0; i < position.count; i++) along[i] = position.getZ(i)
  source.scale(SHADE.width, SHADE.height, SHADE.length)
  source.computeVertexNormals()
  return new BufferGeometry().copy(source).setAttribute('aAlong', new BufferAttribute(along, 1))
}

/** Light has only one side here: looking at the back of the tube gives it depth without doubling it. */
function createShadeMaterial(uTime: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime, uColor: { value: LIGHT.friend } },
    transparent: true,
    depthWrite: false,
    side: BackSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aAlong;
      varying float vAlong;
      varying float vStrength;
      varying vec3 vNormal;
      varying vec3 vToEye;
      void main() {
        vAlong = aAlong;
        vStrength = instanceColor.r;
        vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vNormal = normalMatrix * mat3(instanceMatrix) * normal;
        vToEye = -view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying float vAlong;
      varying float vStrength;
      varying vec3 vNormal;
      varying vec3 vToEye;
      void main() {
        float depth = pow(abs(dot(normalize(vNormal), normalize(vToEye))), 1.4);
        float bands = 0.72 + 0.28 * sin(vAlong * 34.0 + uTime * 6.0);
        float fade = pow(clamp(1.0 - vAlong, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.04, vAlong);
        // From the inside the walls would cover the whole view.
        fade *= mix(0.16, 1.0, smoothstep(90.0, 420.0, length(vToEye)));
        gl_FragColor = vec4(uColor * (0.16 + depth * 0.5) * bands * fade * vStrength, 1.0);
        ${OUTPUT}
      }`,
  })
}
