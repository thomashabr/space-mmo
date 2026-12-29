import type { ShipSpec } from './config.ts'
import { throttleFor } from './flight.ts'
import { clamp } from './math.ts'
import type { FighterBrain, PilotInput, ShipKind } from './types.ts'

// How ships that nobody plays move in a fight. One should be able to tell what is coming
// from the way it flies, long before one sees what it looks like.

export type Tactic =
  /** Fast passes: in, straight through and around again. */
  | 'dart'
  /** Slides around its prey sideways with the nose always on it. */
  | 'circle'
  /** Keeps its distance like a battleship and never stops firing. */
  | 'broadside'

interface Handling {
  tactic: Tactic
  /** Meters to its prey that it tries to keep. A dart has no use for it. */
  hold: number
  /** Rolls out of the way when it gets hit. */
  isNimble: boolean
  /** Radians its turrets can turn away from the nose. Darts aim with the whole ship. */
  swivel: number
}

const DART: Handling = { tactic: 'dart', hold: 0, isNimble: false, swivel: 0 }

const HANDLING: Partial<Record<ShipKind, Handling>> = {
  lancet: { tactic: 'dart', hold: 0, isNimble: true, swivel: 0 },
  vulture: { tactic: 'dart', hold: 0, isNimble: true, swivel: 0 },
  kestrel: { tactic: 'circle', hold: 300, isNimble: true, swivel: 0.3 },
  cleaver: { tactic: 'circle', hold: 260, isNimble: true, swivel: 0.3 },
  condor: { tactic: 'broadside', hold: 480, isNimble: false, swivel: 0.4 },
  spinnaker: { tactic: 'broadside', hold: 560, isNimble: false, swivel: 0.4 },
  anvil: { tactic: 'broadside', hold: 430, isNimble: false, swivel: 0.4 },
}

export const handlingOf = (kind: ShipKind): Handling => HANDLING[kind] ?? DART

/** Seconds a roll takes, and how long a pilot needs to recover from it. */
const DODGE = { seconds: 0.8, rest: 2.4 }

/** Starts a roll right after a hit, unless the last one has only just ended. */
export function flinch(brain: FighterBrain, isHit: boolean, dt: number): void {
  brain.dodge -= dt
  if (!isHit || brain.dodge > -DODGE.rest) return
  brain.dodge = DODGE.seconds
  brain.side = brain.side === 1 ? -1 : 1
}

export const isDodging = (brain: FighterBrain): boolean => brain.dodge > 0

/** A barrel roll. The nose stays where it is, so it still hurts to be in front of it. */
export const dodge = ({ side }: FighterBrain): Partial<PilotInput> => ({ strafe: side, roll: side, lift: 0.4 })

/** Slides around the prey at a distance, up and down as well, so that the round never looks the same twice. */
export function circle(spec: ShipSpec, brain: FighterBrain, range: number, hold: number): Partial<PilotInput> {
  return {
    strafe: brain.side,
    lift: Math.sin(brain.timer * 1.1 + brain.squadId) * 0.7,
    throttle: throttleFor(spec, clamp((range - hold) * 0.9, spec.brakeSpeed, spec.maxSpeed)),
  }
}
