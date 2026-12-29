import { BOOST_RESTART_ENERGY, type ShipSpec } from './config.ts'
import {
  add,
  addScaled,
  angleBetween,
  clamp,
  cross,
  damp,
  dampVec,
  dot,
  FORWARD,
  lengthOf,
  mix,
  multiplyQuat,
  normalize,
  normalizeQuat,
  quatFromRotationVector,
  RIGHT,
  rotate,
  scale,
  smoothstep,
  unrotate,
  UP,
  type Vec3,
  vec3,
} from './math.ts'
import type { PilotInput, ShipState, Sight } from './types.ts'

export const idleInput = (): PilotInput => ({
  sight: null,
  pitch: 0,
  yaw: 0,
  roll: 0,
  throttle: 0,
  strafe: 0,
  lift: 0,
  boost: false,
  fire: false,
  missile: false,
  aimAssist: 0,
  jumpTo: null,
  trade: false,
  rush: false,
})

type Helm = Pick<PilotInput, 'pitch' | 'yaw' | 'roll'>

const LEVELING_STRENGTH = 1.5
const LEVELING_MAX_RATE = 1.3
/** How firmly a hull follows the look of its pilot. A little more and it would swing past it. */
const FOLLOWING = 0.36
/** Radians by which a ship may slide past its nose into a turn. It leaves at once instead of waiting for the hull. */
const MAX_SLIP = 0.85

/**
 * Gently rolls the wings back to the horizon. Thumb players have no roll
 * control, and everyone else loses their bearings in space without it.
 */
function levelingRate(ship: ShipState, manualRoll: number): number {
  const right = rotate(ship.orientation, RIGHT)
  const top = rotate(ship.orientation, UP)
  const forward = rotate(ship.orientation, FORWARD)
  // Near vertical there is no meaningful horizon to level against.
  const horizontal = Math.sqrt(Math.max(0, 1 - forward.y * forward.y))
  const weight = smoothstep(0.25, 0.7, horizontal) * (1 - Math.abs(manualRoll))
  const tilt = Math.atan2(right.y, top.y)
  return clamp(-tilt * LEVELING_STRENGTH, -LEVELING_MAX_RATE, LEVELING_MAX_RATE) * weight
}

function updateBoost(ship: ShipState, spec: ShipSpec, wantsBoost: boolean, dt: number): void {
  // The pilot has to let go first. A held key would otherwise pulse on every bit of regained energy.
  if (ship.boostExhausted && !wantsBoost && ship.energy >= BOOST_RESTART_ENERGY) ship.boostExhausted = false
  ship.boosting = wantsBoost && !ship.boostExhausted && ship.energy > 0
  if (!ship.boosting) return
  ship.energy = Math.max(0, ship.energy - spec.boostDrain * dt)
  ship.shield = Math.min(spec.shield, ship.shield + spec.boostMending * dt)
  ship.secondsSinceEnergyUse = 0
  if (ship.energy === 0) ship.boostExhausted = true
}

/** Turns the hull to where the pilot looks, as soon as there is a reason to. */
function followSight(ship: ShipState, { turnResponse, pitchRate, yawRate }: ShipSpec, { direction, leads }: Sight, throttle: number): Helm {
  if (!leads && throttle === 0 && !ship.boosting) return { pitch: 0, yaw: 0, roll: 0 }
  return { ...steerTowards(ship, direction, (FOLLOWING * turnResponse) / Math.max(pitchRate, yawRate)), roll: 0 }
}

/** A direction between the nose and the look, no more than MAX_SLIP away from the nose. */
function courseBetween(nose: Vec3, look: Vec3, away: number): Vec3 {
  if (away <= MAX_SLIP) return look
  const aside = addScaled(look, nose, -dot(look, nose))
  // Looking straight back, any way around is as good as the other.
  if (lengthOf(aside) < 1e-3) return nose
  return add(scale(nose, Math.cos(MAX_SLIP)), scale(normalize(aside), Math.sin(MAX_SLIP)))
}

/** The velocity a pilot wants, in the axes of what they see. */
function velocityAlong(ship: ShipState, spec: ShipSpec, { direction }: Sight, input: PilotInput, speed: number): Vec3 {
  const nose = rotate(ship.orientation, FORWARD)
  const away = angleBetween(nose, direction)
  // Ships do not rush off sideways, they come around first.
  const pace = clamp(1.25 - away / 1.9, 0.2, 1)
  const right = normalize(cross(direction, UP))
  const top = cross(right, direction)
  const ahead = scale(courseBetween(nose, direction, away), speed * pace)
  return add(ahead, add(scale(right, clamp(input.strafe, -1, 1) * spec.strafeSpeed), scale(top, clamp(input.lift, -1, 1) * spec.strafeSpeed)))
}

export function stepFlight(ship: ShipState, spec: ShipSpec, input: PilotInput, dt: number): void {
  updateBoost(ship, spec, input.boost, dt)

  const { sight } = input
  const helm = sight ? followSight(ship, spec, sight, input.throttle) : input
  const targetRates = vec3(
    clamp(helm.pitch, -1, 1) * spec.pitchRate,
    -clamp(helm.yaw, -1, 1) * spec.yawRate,
    -clamp(helm.roll, -1, 1) * spec.rollRate + levelingRate(ship, helm.roll),
  )
  ship.angularVelocity = dampVec(ship.angularVelocity, targetRates, spec.turnResponse, dt)
  const turn = quatFromRotationVector(scale(ship.angularVelocity, dt))
  ship.orientation = normalizeQuat(multiplyQuat(ship.orientation, turn))

  const throttle = clamp(input.throttle, -1, 1)
  const cruise =
    throttle >= 0
      ? mix(spec.cruiseSpeed, spec.maxSpeed, throttle)
      : mix(spec.cruiseSpeed, spec.brakeSpeed, -throttle)
  const speed = ship.boosting ? spec.boostSpeed : cruise
  const wanted = sight
    ? velocityAlong(ship, spec, sight, input, speed)
    : add(
        scale(rotate(ship.orientation, FORWARD), speed),
        add(scale(rotate(ship.orientation, RIGHT), clamp(input.strafe, -1, 1) * spec.strafeSpeed), scale(rotate(ship.orientation, UP), clamp(input.lift, -1, 1) * spec.strafeSpeed)),
      )
  const grip = ship.boosting ? spec.boostGrip : spec.grip
  ship.velocity = dampVec(ship.velocity, wanted, grip, dt)
  ship.position = add(ship.position, scale(ship.velocity, dt))
}

/** Throttle that keeps a ship at a speed, as far as it is able to. */
export const throttleFor = ({ brakeSpeed, cruiseSpeed, maxSpeed }: ShipSpec, speed: number): number =>
  clamp((speed - cruiseSpeed) / (speed > cruiseSpeed ? maxSpeed - cruiseSpeed : cruiseSpeed - brakeSpeed), -1, 1)

/** Stick deflection that turns the nose towards a world direction. */
export function steerTowards(ship: ShipState, direction: Vec3, gain = 2.2): { pitch: number; yaw: number } {
  const local = unrotate(ship.orientation, normalize(direction))
  const yawError = Math.atan2(local.x, -local.z)
  const pitchError = Math.atan2(local.y, Math.hypot(local.x, local.z))
  return { pitch: clamp(pitchError * gain, -1, 1), yaw: clamp(yawError * gain, -1, 1) }
}

export function stepReserves(ship: ShipState, spec: ShipSpec, dt: number): void {
  ship.secondsSinceDamage += dt
  ship.secondsSinceEnergyUse += dt
  if (ship.secondsSinceDamage > spec.shieldDelay) {
    ship.shield = Math.min(spec.shield, ship.shield + spec.shieldRegen * dt)
  }
  if (ship.secondsSinceEnergyUse > spec.energyDelay) {
    ship.energy = Math.min(spec.energy, ship.energy + spec.energyRegen * dt)
  }
}

export const speedOf = (ship: ShipState): number => lengthOf(ship.velocity)

/** Smoothed roll that the hull leans into while turning or sliding sideways. Purely cosmetic, but shared by all views. */
export function bankAngle(ship: ShipState, { yawRate, strafeSpeed }: ShipSpec, current: number, dt: number): number {
  // Pilots aim with their ship, so theirs stays calm.
  if (ship.team === 'player') return damp(current, ship.angularVelocity.y * 0.42, 5, dt)
  const slide = clamp(unrotate(ship.orientation, ship.velocity).x / Math.max(strafeSpeed, 1), -1, 1)
  // Nimble ships throw themselves into a curve, heavy ones only tilt.
  return damp(current, clamp(ship.angularVelocity.y * yawRate * 0.62 - slide * 0.3 * yawRate, -1.25, 1.25), 1.5 + yawRate * 2.2, dt)
}
