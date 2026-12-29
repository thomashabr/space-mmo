import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { Copies, type Wearer } from './copies.ts'
import type { Fragment } from './fracture.ts'

/** Pieces of something that just fell apart. */
interface Wreck {
  look: Wearer
  /** Turn and size of the whole at the moment it broke. */
  turn: Quaternion
  scale: number
  age: number
  seconds: number
  pieces: { position: Vector3; velocity: Vector3; axis: Vector3; spin: number }[]
}

/** Pieces dwindle during this last share of their time. */
const DWINDLE = 0.4

const matrix = new Matrix4()
const position = new Vector3()
const turn = new Quaternion()
const scaling = new Vector3()

/** Everything of one shape that is falling apart right now. Usually that is nothing at all. */
export class Breakage {
  readonly group = new Group()
  private readonly fragments: readonly Fragment[]
  private readonly copies: Copies[]
  private wrecks: Wreck[] = []

  constructor(fragments: readonly Fragment[]) {
    this.fragments = fragments
    this.copies = fragments.map(({ parts }) => new Copies(parts, 2))
    this.group.add(...this.copies.flatMap(({ meshes }) => meshes))
  }

  /** `size` is the radius of the whole and `pace` how suddenly it bursts. */
  add(middle: Vector3, facing: Quaternion, scale: number, size: number, pace: number, look: Wearer): void {
    this.wrecks.push({
      look,
      turn: facing.clone(),
      scale,
      age: 0,
      seconds: MathUtils.randFloat(3.6, 5) / Math.sqrt(pace),
      pieces: this.fragments.map((fragment) => {
        const outward = fragment.middle.clone().multiplyScalar(scale).applyQuaternion(facing)
        return {
          position: outward.clone().add(middle),
          velocity: outward.addScaledVector(new Vector3().randomDirection(), size * 0.35).multiplyScalar(MathUtils.randFloat(0.5, 1.1) * pace),
          axis: new Vector3().randomDirection(),
          spin: MathUtils.randFloat(0.3, 1.9) * pace,
        }
      }),
    })
  }

  clear(): void {
    this.wrecks = []
  }

  update(dt: number, eye: Vector3): void {
    this.wrecks = this.wrecks.filter((wreck) => (wreck.age += dt) < wreck.seconds)
    for (const [i, copies] of this.copies.entries()) {
      copies.begin()
      const { middle } = this.fragments[i]
      for (const { look, turn: facing, scale, age, seconds, pieces } of this.wrecks) {
        const { position: place, velocity, axis, spin } = pieces[i]
        place.addScaledVector(velocity, dt)
        const size = scale * MathUtils.smoothstep(1 - age / seconds, 0, DWINDLE)
        turn.setFromAxisAngle(axis, age * spin).multiply(facing)
        // The piece turns around its own middle, although its corners are measured from that of the whole.
        position.copy(middle).multiplyScalar(-size).applyQuaternion(turn).add(place).sub(eye)
        copies.add(matrix.compose(position, turn, scaling.setScalar(size)), look, 0.4)
      }
      copies.end()
    }
  }
}
