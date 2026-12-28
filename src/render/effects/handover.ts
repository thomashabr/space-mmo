import { type Color, MathUtils, Vector3 } from 'three'
import type { WorldEvent } from '../../sim/types.ts'
import { toVector } from '../pose.ts'
import type { SpriteBatch } from './sprites.ts'

interface Piece {
  from: Vector3
  /** Null follows a ship, otherwise the cargo flies to a station. */
  buyerId: number | null
  to: Vector3
  /** Where the arc leads through, measured from the straight way. */
  detour: Vector3
  color: Color
  /** Negative until its turn comes. */
  age: number
  seconds: number
}

type Sale = Extract<WorldEvent, { type: 'cargoSold' }>

/** More pieces than this only blur into each other. */
const MOST = 26
const PAUSE = 0.055
const point = new Vector3()
const before = new Vector3()

/** Sold cargo flies over to the buyer, one piece after another. */
export class Handover {
  private pieces: Piece[] = []
  private readonly colorOf: (item: Sale['sales'][number]['item']) => Color

  constructor(colorOf: Handover['colorOf']) {
    this.colorOf = colorOf
  }

  start({ sales, position, to, buyerId }: Sale): void {
    const load = sales.flatMap(({ item, amount }) => Array.from({ length: amount }, () => item))
    const every = Math.max(1, load.length / MOST)
    const [from, target] = [toVector(position), toVector(to)]
    const way = from.distanceTo(target)
    for (let i = 0; i * every < load.length; i++) {
      this.pieces.push({
        from,
        buyerId,
        to: target,
        detour: new Vector3().randomDirection().multiplyScalar(Math.min(60, way * 0.16) * MathUtils.randFloat(0.4, 1)),
        color: this.colorOf(load[Math.floor(i * every)]),
        age: -i * PAUSE,
        seconds: 0.7 + way / 700,
      })
    }
  }

  clear(): void {
    this.pieces = []
  }

  update(positionOf: (shipId: number) => Vector3 | undefined, dt: number, sprites: SpriteBatch): void {
    this.pieces = this.pieces.filter((piece) => piece.age < piece.seconds)
    for (const piece of this.pieces) {
      piece.age += dt
      if (piece.age < 0) continue
      const buyer = piece.buyerId === null ? undefined : positionOf(piece.buyerId)
      if (buyer) piece.to.copy(buyer)
      const share = Math.min(piece.age / piece.seconds, 1)
      this.place(point, piece, share)
      this.place(before, piece, Math.max(0, share - 0.05))
      // It starts right in front of the camera, where anything bright would look like a hit.
      const light = Math.sin(Math.PI * share) ** 0.9
      const course = before.subVectors(point, before)
      const length = course.length()
      sprites.glow(point, 2.2, piece.color, light * 0.8)
      sprites.streak(point, course.divideScalar(length || 1), 1.2 + length, 0.7, piece.color, light * 1.3)
    }
  }

  private place(target: Vector3, { from, to, detour }: Piece, share: number): void {
    // Slow at both ends, as if somebody handed it over and somebody else caught it.
    target.lerpVectors(from, to, share * share * (3 - 2 * share)).addScaledVector(detour, Math.sin(Math.PI * share))
  }
}
