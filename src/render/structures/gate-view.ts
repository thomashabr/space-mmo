import {
  AdditiveBlending,
  CircleGeometry,
  DoubleSide,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three'
import { random, randomBetween, randomDirection } from '../../sim/random.ts'
import { GATE_RADIUS } from '../../sim/atlas.ts'
import { ANCHORS } from '../../sim/landmarks/gate.ts'
import { NOISE, OUTPUT } from '../glsl.ts'
import { LIGHT } from '../palette.ts'
import { GATE_SEGMENTS } from './gate-segment.ts'
import type { GateShape } from './index.ts'
import { MixedSwarm, Swarm } from './swarm.ts'

/** Pieces that came loose, in the order in which they return. */
const LOOSE = [4, 21, 5, 13, 22, 14, 6, 27, 15]
/** Share of the rebuilding during which one piece flies home. */
const FLIGHT = 0.3
/** From here on light runs around the hoop. */
const IGNITION = 0.74
/** The gate sleeps, but it is not dead. */
const DORMANT = 0.05

interface Segment {
  home: Quaternion
  /** Where it floats while the gate is broken. Null for pieces that never moved. */
  drift: { offset: Vector3; turn: Quaternion; axis: Vector3; order: number } | null
}

const matrix = new Matrix4()
const position = new Vector3()
const turn = new Quaternion()
const sway = new Quaternion()
const WHOLE = new Vector3(1, 1, 1)
const HOOP_AXIS = new Vector3(0, 0, 1)

/** The old gate. It pulls itself together as the story reaches its end. */
export class GateView {
  readonly group = new Group()
  private readonly hoop: MixedSwarm
  private readonly anchors: Swarm
  private readonly segments = createSegments()
  private readonly film = createFilm()
  private time = 0

  constructor({ segments, anchor }: GateShape) {
    this.hoop = new MixedSwarm(segments, GATE_SEGMENTS)
    this.anchors = new Swarm(anchor, ANCHORS.angles.length)
    // Anchors are built on top of the hoop.
    ANCHORS.angles.forEach((angle, i) => this.anchors.place(i, matrix.makeRotationZ(angle - Math.PI / 2)))
    this.group.add(this.hoop.group, this.anchors.group, this.film.mesh)
  }

  /** `progress` 0 is a ruin, 1 an open gate. */
  update(progress: number, dt: number): void {
    this.time += dt
    this.segments.forEach(({ home, drift }, i) => {
      position.set(0, 0, 0)
      turn.copy(home)
      if (drift) {
        const start = (drift.order / LOOSE.length) * (IGNITION - FLIGHT)
        const away = 1 - MathUtils.smootherstep(progress, start, start + FLIGHT)
        position.copy(drift.offset).multiplyScalar(away)
        // Turns around its own place on the hoop instead of the middle of the gate.
        const spot = new Vector3(GATE_RADIUS, 0, 0).applyQuaternion(home)
        sway.setFromAxisAngle(drift.axis, this.time * 0.03)
        const swing = new Quaternion().slerp(sway.multiply(drift.turn), away)
        position.add(spot).sub(spot.clone().applyQuaternion(swing))
        turn.premultiply(swing)
      }
      this.hoop.place(i, matrix.compose(position, turn, WHOLE))
      const flicker = DORMANT * (0.6 + 0.4 * Math.sin(this.time * 0.9 + i * 2.1))
      const lit = MathUtils.clamp(((progress - IGNITION) / (1 - IGNITION)) * (GATE_SEGMENTS + 2) - i, 0, 1)
      this.hoop.light(i, Math.max(flicker, lit * (1.7 + 0.2 * Math.sin(this.time * 2 - i * 0.42))))
    })
    this.hoop.commit()
    const awake = MathUtils.smoothstep(progress, IGNITION, 1)
    ANCHORS.angles.forEach((_, i) => this.anchors.light(i, MathUtils.lerp(DORMANT, 0.9 + 0.15 * Math.sin(this.time * 1.4 + i * 2), awake)))
    this.anchors.commit()
    this.film.uTime.value = this.time
    this.film.uLit.value = MathUtils.damp(this.film.uLit.value, progress >= 1 ? 1 : 0, 0.8, dt)
    this.film.mesh.visible = this.film.uLit.value > 0.01
  }
}

function createSegments(): Segment[] {
  const dice = { randomState: 911 }
  return Array.from({ length: GATE_SEGMENTS }, (_, i): Segment => {
    const angle = (i / GATE_SEGMENTS) * Math.PI * 2
    const home = new Quaternion().setFromAxisAngle(HOOP_AXIS, angle)
    const order = LOOSE.indexOf(i)
    if (order < 0) return { home, drift: null }
    const axis = randomDirection(dice)
    const spin = new Vector3(axis.x, axis.y, axis.z)
    const outward = randomBetween(dice, 40, 210)
    return {
      home,
      drift: {
        offset: new Vector3(Math.cos(angle) * outward, Math.sin(angle) * outward, randomBetween(dice, 60, 240) * (random(dice) < 0.5 ? -1 : 1)),
        turn: new Quaternion().setFromAxisAngle(spin, randomBetween(dice, 0.5, 1.6)),
        axis: spin,
        order,
      },
    }
  })
}

/** The surface one flies through: ripples of light, thin enough to see the stars behind. */
function createFilm() {
  const uTime = { value: 0 }
  const uLit = { value: 0 }
  const material = new ShaderMaterial({
    uniforms: { uTime, uLit, uColor: { value: LIGHT.friend } },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vPoint;
      void main() {
        vPoint = position.xy / ${GATE_RADIUS.toFixed(1)};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLit;
      uniform vec3 uColor;
      varying vec2 vPoint;
      ${NOISE}
      void main() {
        float r = length(vPoint);
        float swirl = fbm(vec3(vPoint * 3.2, uTime * 0.12), 4);
        float waves = sin(r * 42.0 - uTime * 2.4 + swirl * 13.0) * 0.5 + 0.5;
        float rim = smoothstep(0.35, 0.94, r);
        // Opens from the edge towards the middle.
        float open = smoothstep(1.0 - uLit * 1.3, 1.15 - uLit * 1.3, r);
        float strength = (pow(waves, 3.0) * 0.16 + 0.03) * (0.25 + rim) + pow(rim, 5.0) * 0.55;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), rim * 0.35) * strength * open * uLit, 1.0);
        ${OUTPUT}
      }`,
  })
  const mesh = new Mesh(new CircleGeometry(GATE_RADIUS - 30, 96), material)
  mesh.renderOrder = 6
  mesh.visible = false
  return { mesh, uTime, uLit }
}
