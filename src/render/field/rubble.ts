import { MathUtils, Vector3 } from 'three'

/** How one rock differs from all others of the same shape. */
export interface RockLook {
  shape: number
  axis: { x: number; y: number; z: number }
  /** Radians per second. */
  speed: number
  phase: number
  tint: number
}

interface Piece extends RockLook {
  position: Vector3
  velocity: Vector3
  radius: number
  age: number
  seconds: number
}

/** Pieces crumble during this last share of their time. */
const CRUMBLE = 0.45

/** What is left of rocks that were shot to pieces. The pieces look like the rock they come from and turn to dust. */
export class Rubble {
  private pieces: Piece[] = []

  shatter(middle: Vector3, radius: number, { tint }: RockLook, shapes: number): void {
    const count = Math.round(MathUtils.clamp(7 + radius * 0.3, 8, 24))
    for (let i = 0; i < count; i++) {
      const outward = new Vector3().randomDirection()
      this.pieces.push({
        position: outward.clone().multiplyScalar(radius * MathUtils.randFloat(0.2, 0.65)).add(middle),
        velocity: outward.clone().multiplyScalar((9 + radius * 0.5) * MathUtils.randFloat(0.35, 1)),
        // A few large pieces and many small ones, the way stone really breaks.
        radius: radius * MathUtils.lerp(0.09, 0.46, Math.random() ** 2.2),
        shape: MathUtils.randInt(0, shapes - 1),
        axis: new Vector3().randomDirection(),
        speed: MathUtils.randFloat(0.4, 2.2),
        phase: Math.random() * Math.PI * 2,
        tint,
        age: 0,
        seconds: MathUtils.randFloat(3.5, 6.5),
      })
    }
  }

  update(dt: number, draw: (position: Vector3, radius: number, look: RockLook) => void): void {
    this.pieces = this.pieces.filter((piece) => {
      piece.age += dt
      piece.position.addScaledVector(piece.velocity, dt)
      const left = 1 - piece.age / piece.seconds
      if (left <= 0) return false
      draw(piece.position, piece.radius * MathUtils.smoothstep(left, 0, CRUMBLE), piece)
      return true
    })
  }

  clear(): void {
    this.pieces = []
  }
}
