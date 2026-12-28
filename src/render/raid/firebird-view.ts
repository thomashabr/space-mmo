import { type DataTexture, Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { NOVA, RAID } from '../../sim/config.ts'
import { beatAt, EYES, mirror, PLUMES, type Plume, plumeLength, wingAt } from '../../sim/firebird.ts'
import type { Vec3 } from '../../sim/math.ts'
import { hasBody } from '../../sim/raid.ts'
import type { RaidStage, RaidState, World } from '../../sim/types.ts'
import { copyVec, poseBetween } from '../pose.ts'
import { VERTEBRA } from '../structures/firebird/arm.ts'
import { DOOR_HINGE } from '../structures/firebird/body.ts'
import { COVERT_LENGTH, PLUME_LENGTH } from '../structures/firebird/feathers.ts'
import type { Fire } from '../structures/firebird/fire.ts'
import type { FirebirdShape } from '../structures/firebird/index.ts'
import { createSectionBody } from '../structures/giant-view.ts'
import { Swarm } from '../structures/swarm.ts'
import { Flames } from './flames.ts'

const SIDES = [1, -1] as const
/** Short feathers covering the roots of the long ones on each wing. */
const COVERTS = 13
/** Feathers in the gaps between the long ones, a little behind them. */
const FILLERS = PLUMES - 1
const TAIL = 7
/** Each eye feeds the fire in its own feather and in the two before it. */
const EYES_ON_WING = EYES / 2
const eyeOf = (plume: number): number => Math.floor((plume / PLUMES) * EYES_ON_WING)
/** What is left in a feather whose eye is gone. */
const BURNED_OUT = 0.05
/** Seconds his feathers drift through the dark after he has fallen apart. */
const DRIFT_SECONDS = 4.6

/** How hot he is inside, how high the flames on his feathers are and how far the doors in his chest stand open. */
interface Mood {
  heat: number
  flames: number
  doors: number
}

const MOODS: Record<RaidStage, Mood> = {
  asleep: { heat: 0.1, flames: 0, doors: 0 },
  waking: { heat: 1, flames: 0.5, doors: 0 },
  feathers: { heat: 1, flames: 0.55, doors: 0 },
  opening: { heat: 1.25, flames: 1.2, doors: 1 },
  heart: { heat: 1.15, flames: 1.1, doors: 1 },
  falling: { heat: 0.3, flames: 0.3, doors: 1 },
  ashes: { heat: 0, flames: 0, doors: 1 },
  phoenix: { heat: 0, flames: 0, doors: 1 },
  won: { heat: 0, flames: 0, doors: 1 },
}

const matrix = new Matrix4()
const across = new Vector3()
const front = new Vector3()
const along = new Vector3()
const root = new Vector3()
const other = new Vector3()
const size = new Vector3()
const turn = new Quaternion()

/** How far everything has drifted apart, 0 for a bird in one piece. */
let loose = 0

/** The place of a feather or a bone that starts at `root` and grows `along`, with its face to the `front`. */
function pose(scale: number): Matrix4 {
  if (loose > 0) {
    // Every piece finds its own way, but always the same one.
    const own = Math.sin(root.x * 12.9 + root.y * 78.2 + along.x * 37.7) * 43.7
    other.set(Math.sin(own), Math.sin(own * 1.7), Math.sin(own * 2.3))
    root.addScaledVector(along, loose * 150).addScaledVector(other, loose * 120)
    along.addScaledVector(other, loose * 0.9).normalize()
    scale *= 1 - MathUtils.smoothstep(loose, 0.35, 1)
  }
  front.addScaledVector(along, -front.dot(along)).normalize()
  across.crossVectors(front, along)
  turn.setFromRotationMatrix(matrix.makeBasis(across, front, along))
  return matrix.compose(root, turn, size.setScalar(scale))
}

/** The boss of the raid. The rules say where his bones are, this hangs stone and fire on them. */
export class FirebirdView {
  readonly root = new Group()
  /** 0 is cold ash, 1 a healthy fire. */
  heat = 0
  private readonly body: Group
  private readonly doors: Group[]
  private readonly plumes: Swarm
  private readonly eyedPlumes: Swarm
  private readonly coverts: Swarm
  private readonly bones: Swarm
  private readonly flames: Flames
  private readonly fires: Fire[]
  private readonly mood: Mood = { ...MOODS.asleep }
  /** Fire of each eye, first those on the right wing. */
  private readonly eyes: number[] = Array.from({ length: EYES }, () => 0)
  private raidId = 0
  private time = 0

  constructor({ body, doors, plume, eyedPlume, covert, vertebra, fires }: FirebirdShape, noise: DataTexture) {
    this.body = createSectionBody(body)
    this.doors = doors.map((door, i) => {
      const hinged = createSectionBody(door)
      hinged.position.copy(DOOR_HINGE)
      hinged.position.x *= SIDES[i]
      return hinged
    })
    this.plumes = new Swarm(plume, (PLUMES + FILLERS) * 2 - EYES + TAIL)
    this.eyedPlumes = new Swarm(eyedPlume, EYES)
    this.coverts = new Swarm(covert, COVERTS * 2)
    this.bones = new Swarm(vertebra, (wingAt({ spread: 1, beat: 0 }).arm.length - 1) * 2)
    this.flames = new Flames(noise, PLUMES * 2 + TAIL, { width: 62, from: 40, to: 430 })
    this.fires = fires
    this.root.add(
      this.body,
      ...this.doors,
      ...[this.plumes, this.eyedPlumes, this.coverts, this.bones].map(({ group }) => group),
      this.flames.mesh,
    )
  }

  update(world: World, raid: RaidState, alpha: number, dt: number): void {
    this.time += dt
    if (raid.id !== this.raidId) this.reset(raid)
    this.feel(world, raid, dt)
    const isWhole = hasBody(raid.stage)
    loose = raid.stage === 'ashes' ? raid.age / DRIFT_SECONDS : 0
    this.root.visible = isWhole || (loose > 0 && loose < 1)
    if (!this.root.visible) return
    this.body.visible = isWhole
    for (const door of this.doors) door.visible = isWhole
    poseBetween(this.root, raid, alpha)
    const spread = MathUtils.lerp(raid.lastWings, raid.wings, alpha)
    this.poseWings(spread, beatAt(world.time) * spread)
    this.poseTail()
    for (const swarm of [this.plumes, this.eyedPlumes, this.coverts, this.bones]) swarm.commit()
    this.flames.commit(this.time, this.mood.flames > 0.03)
    for (const { heat, time } of this.fires) {
      heat.value = this.heat
      time.value = this.time
    }
    this.doors.forEach((door, i) => door.rotation.set(0, MathUtils.smootherstep(this.mood.doors, 0, 1) * -1.9 * SIDES[i], 0))
  }

  /** Another visit, another bird. */
  private reset({ id, stage }: RaidState): void {
    this.raidId = id
    Object.assign(this.mood, MOODS[stage])
    this.eyes.fill(BURNED_OUT)
  }

  private feel(world: World, { stage, age, feathers, attack }: RaidState, dt: number): void {
    const { mood } = this
    const wanted = MOODS[stage]
    const pace = stage === 'falling' ? 0.7 : 1.5
    mood.heat = MathUtils.damp(mood.heat, wanted.heat, pace, dt)
    mood.flames = MathUtils.damp(mood.flames, wanted.flames, pace, dt)
    mood.doors = MathUtils.damp(mood.doors, wanted.doors, 1.8, dt)
    const breath = 0.94 + 0.06 * Math.sin(this.time * (stage === 'asleep' ? 0.9 : 2.6))
    const charge = attack?.type === 'nova' ? Math.min(1, attack.age / NOVA.chargeSeconds) : 0
    // A dying fire flickers.
    const flicker = stage === 'falling' ? 0.55 + 0.45 * Math.sin(this.time * 23) * Math.sin(this.time * 37) : 1
    this.heat = (mood.heat * breath + charge ** 2 * 1.4) * flicker
    for (let i = 0; i < EYES; i++) {
      const isLit = stage !== 'feathers' || world.ships.some((ship) => ship.id === feathers[i] && ship.alive)
      // While he wakes up the fire runs from the shoulders to the tips.
      const isReached = stage !== 'waking' || age > RAID.wakingSeconds * (0.3 + 0.2 * (i % EYES_ON_WING))
      this.eyes[i] = MathUtils.damp(this.eyes[i], isLit && isReached ? 1 : BURNED_OUT, isLit ? 2.2 : 5, dt)
    }
  }

  private poseWings(spread: number, beat: number): void {
    const { arm, plumes } = wingAt({ spread, beat })
    let plain = 0
    let eyed = 0
    let burning = TAIL
    for (const [s, side] of SIDES.entries()) {
      const seen = (point: Vec3): Vec3 => (side === 1 ? point : mirror(point))
      const fireOf = (plume: number): number => this.eyes[s * EYES_ON_WING + eyeOf(plume)]

      for (const [i, plume] of plumes.entries()) {
        copyVec(root, seen(plume.root))
        aim(seen, plume, plume, 0)
        const place = pose(plume.length / PLUME_LENGTH)
        const fire = fireOf(i)
        this.flames.place(burning++, place, fire * this.mood.flames)
        if (i % 3 === 2) {
          this.eyedPlumes.place(eyed, place)
          this.eyedPlumes.light(eyed++, fire)
        } else {
          this.plumes.place(plain, place)
          this.plumes.light(plain++, fire)
        }
      }

      for (let i = 0; i < FILLERS; i++) {
        aim(seen, plumes[i], plumes[i + 1], 0.5)
        copyVec(root, seen(plumes[i].root)).lerp(copyVec(other, seen(plumes[i + 1].root)), 0.5).addScaledVector(front, -7)
        this.plumes.place(plain, pose((plumeLength((i + 0.5) / FILLERS) / PLUME_LENGTH) * 0.84))
        this.plumes.light(plain++, fireOf(i))
      }

      const bones = arm.length - 1
      for (let i = 0; i < COVERTS; i++) {
        const u = (i + 0.35) / COVERTS
        const step = u * (PLUMES - 1)
        aim(seen, plumes[Math.floor(step)], plumes[Math.ceil(step)], step % 1)
        const bone = u * bones
        copyVec(root, seen(arm[Math.floor(bone)])).lerp(copyVec(other, seen(arm[Math.ceil(bone)])), bone % 1)
        root.addScaledVector(front, 14).addScaledVector(along, -13)
        this.coverts.place(s * COVERTS + i, pose((plumeLength(u) * 0.36) / COVERT_LENGTH))
        this.coverts.light(s * COVERTS + i, fireOf(step))
      }

      for (let i = 0; i < bones; i++) {
        const u = i / (bones - 1)
        copyVec(front, seen(plumes[Math.round(u * (PLUMES - 1))].face))
        copyVec(along, seen(arm[i + 1])).sub(copyVec(root, seen(arm[i])))
        const length = along.length()
        root.addScaledVector(along, 0.5)
        along.divideScalar(length)
        this.bones.place(s * bones + i, pose((length / VERTEBRA) * MathUtils.lerp(1, 0.6, u)))
        this.bones.light(s * bones + i, Math.max(0.35, fireOf(u * (PLUMES - 1))))
      }
    }
  }

  private poseTail(): void {
    const first = this.plumes.count - TAIL
    for (let i = 0; i < TAIL; i++) {
      const side = i - (TAIL - 1) / 2
      const sway = Math.sin(this.time * 0.8 - Math.abs(side) * 0.5) * 0.05
      const fan = side * 0.15 + sway * Math.sign(side)
      along.set(Math.sin(fan), -Math.cos(fan), 0.24 + 0.04 * Math.sin(this.time * 0.6 + i)).normalize()
      front.set(0, 0, -1)
      root.set(side * 6, -104, 16 + Math.abs(side) * 1.5)
      const place = pose(0.98 - Math.abs(side) * 0.12)
      this.plumes.place(first + i, place)
      this.plumes.light(first + i, 1)
      this.flames.place(i, place, this.mood.flames)
    }
  }
}

/** Points `along` and `front` between two neighbouring feathers. */
function aim(seen: (point: Vec3) => Vec3, from: Plume, to: Plume, share: number): void {
  copyVec(along, seen(from.direction)).lerp(copyVec(other, seen(to.direction)), share).normalize()
  copyVec(front, seen(from.face)).lerp(copyVec(other, seen(to.face)), share)
}
