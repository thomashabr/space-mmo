/** A movement of the view in radians. */
export interface Turn {
  right: number
  up: number
}

/** What is held down on one input device. Values are summed, so devices can be mixed freely. */
export interface DeviceState {
  /** Right is positive. */
  strafe: number
  /** Up is positive. */
  lift: number
  throttle: number
  boost: boolean
  fire: boolean
  missile: boolean
}

export interface Device {
  /** Radians of aiming help. A thumb on glass deserves more of it than a mouse. */
  readonly aimAssist: number
  /** Pulls the crosshair towards the target when it is almost there. */
  readonly magnetism: number
  /** Whether the player has just used this device. */
  readonly active: boolean
  /** How far the view has turned since the last picture. */
  turn(dt: number): Turn
  read(): DeviceState
  /** Drops everything held down, for example when the game pauses. */
  release(): void
}

export const restingState = (): DeviceState => ({ strafe: 0, lift: 0, throttle: 0, boost: false, fire: false, missile: false })
