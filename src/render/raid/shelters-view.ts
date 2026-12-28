import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { GATE_RADIUS } from '../../sim/atlas.ts'
import { RAID } from '../../sim/config.ts'
import { HOOP_RADIUS, SHELTER_ARC, SHELTERS } from '../../sim/firebird.ts'
import type { Vec3 } from '../../sim/math.ts'
import type { RaidState } from '../../sim/types.ts'
import { copyQuat, copyVec } from '../pose.ts'
import { GATE_SEGMENTS, HALF_ARC } from '../structures/gate-segment.ts'
import type { Structures } from '../structures/index.ts'
import { MixedSwarm, Swarm } from '../structures/swarm.ts'

const SEGMENTS = GATE_SEGMENTS / SHELTERS
/** Seconds a used shelter takes to fall apart. */
const MELTING_SECONDS = 4.5
/** Light in the seams of the dead gate, while it sleeps with him and once it is on fire. */
const DORMANT = 0.12
const BURNING = 0.5

/** The dead gate is larger than the one in the harbor. */
const SCALE = HOOP_RADIUS / GATE_RADIUS

const HOOP_AXIS = new Vector3(0, 0, 1)
const HALF_TURN = new Quaternion(1, 0, 0, 0)
const piece = new Matrix4()
const segment = new Matrix4()
const position = new Vector3()
const turn = new Quaternion()
const home = new Vector3()
const homeTurn = new Quaternion()
const drift = new Vector3()
const tumble = new Quaternion()
const size = new Vector3()

/** The gate he slept in. Once he spreads his wings it breaks into pieces to hide behind. */
export class SheltersView {
  readonly group = new Group()
  private readonly hoop: MixedSwarm
  private readonly ends: Swarm
  /** Seconds since each piece gave its life for a pilot. */
  private readonly melted: number[] = Array.from({ length: SHELTERS }, () => 0)
  private time = 0

  constructor({ burntGate }: Structures) {
    this.hoop = new MixedSwarm(burntGate.segments, GATE_SEGMENTS)
    this.ends = new Swarm(burntGate.tornEnd, SHELTERS * 2)
    this.group.add(this.hoop.group, this.ends.group)
  }

  /** `beckons` lights up all pieces that still offer shade. */
  update({ stage, age, shelters }: RaidState, nest: Vec3, beckons: number, dt: number): void {
    this.time += dt
    shelters.forEach((shelter, i) => {
      const open = stage === 'asleep' ? 0 : stage === 'waking' ? MathUtils.smootherstep(age, 0.7 + i * 0.05, RAID.wakingSeconds - 0.4) : 1
      const angle = i * SHELTER_ARC
      homeTurn.setFromAxisAngle(HOOP_AXIS, angle)
      home.set(Math.cos(angle) * HOOP_RADIUS + nest.x, Math.sin(angle) * HOOP_RADIUS + nest.y, nest.z)
      position.copy(home).lerp(copyVec(drift, shelter.position), open)
      turn.slerpQuaternions(homeTurn, copyQuat(tumble, shelter.orientation), open)
      piece.compose(position, turn, size.setScalar(1))

      this.melted[i] = shelter.standing ? 0 : this.melted[i] + dt
      const gone = MathUtils.clamp(this.melted[i] / MELTING_SECONDS, 0, 1)
      for (let k = 0; k < SEGMENTS; k++) {
        this.placeSegment(k - (SEGMENTS - 1) / 2, gone)
        const pulse = 0.75 + 0.25 * Math.sin(this.time * 6 - i)
        this.hoop.place(i * SEGMENTS + k, segment.premultiply(piece))
        const flicker = 0.75 + 0.25 * Math.sin(this.time * 2.3 + (i * SEGMENTS + k) * 1.7)
        const smoulder = MathUtils.lerp(DORMANT, BURNING, open) * flicker * (1 - gone)
        this.hoop.light(i * SEGMENTS + k, Math.max(smoulder, beckons * pulse * (shelter.standing ? 1.4 : 0)))
      }
      for (const side of [1, -1]) {
        const index = i * 2 + (side > 0 ? 1 : 0)
        this.placeEnd(side, open * (1 - MathUtils.smoothstep(gone, 0, 0.3)))
        this.ends.place(index, segment.premultiply(piece))
        this.ends.light(index, 0.5 + 0.25 * Math.sin(this.time * 1.9 + index * 2.4))
      }
    })
    this.hoop.commit()
    this.ends.commit()
  }

  /** Torn metal shows once the hoop has broken. */
  private placeEnd(side: number, share: number): void {
    const angle = side * (SHELTER_ARC / 2 - MathUtils.degToRad(HALF_ARC * 0.05))
    turn.setFromAxisAngle(HOOP_AXIS, angle)
    if (side < 0) turn.multiply(HALF_TURN)
    position.set((Math.cos(angle) - 1) * HOOP_RADIUS, Math.sin(angle) * HOOP_RADIUS, 0)
    segment.compose(position, turn, size.setScalar(SCALE * Math.max(share, 1e-4)))
  }

  /** `step` counts from the middle of the piece. Its own middle lies in the origin, that of the gate on the -X axis. */
  private placeSegment(step: number, gone: number): void {
    const angle = (step / GATE_SEGMENTS) * Math.PI * 2
    turn.setFromAxisAngle(HOOP_AXIS, angle)
    // The parts drift aside and burn away.
    drift.set(Math.cos(angle), Math.sin(angle) + step, step * 0.6 + 0.3).multiplyScalar(gone * 150)
    tumble.setFromAxisAngle(HOOP_AXIS, 0).slerp(homeTurn, gone * 0.4)
    const scale = SCALE * (1 - MathUtils.smoothstep(gone, 0.55, 1))
    // The segment itself sits on the hoop, so it shrinks towards its own middle.
    position.set(Math.cos(angle), Math.sin(angle), 0).multiplyScalar(HOOP_RADIUS - GATE_RADIUS * scale)
    position.x -= HOOP_RADIUS
    segment.compose(position.add(drift), turn, size.setScalar(scale))
  }
}
