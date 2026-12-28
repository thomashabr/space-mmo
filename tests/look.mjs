import { idleInput } from '../src/sim/flight.ts'
import { add, angleBetween, FORWARD, lookRotation, normalize, rotate, scale, slerp, sub, UP } from '../src/sim/math.ts'
import { STEP_SECONDS } from '../src/sim/world.ts'

// Looks around the way a player does: from behind and above the ship, and no faster than a hand moves a mouse.

const BEHIND = 52
const ABOVE = 15
/** Radians per second. */
const QUICKNESS = 2.6

const eyeFor = (direction) => add(scale(direction, -BEHIND), scale(UP, ABOVE))

/** Puts the crosshair on a point. The camera moves along with the look, so it takes a few glances. */
function directionTo(ship, point) {
  let direction = normalize(sub(point, ship.position))
  for (let i = 0; i < 3; i++) direction = normalize(sub(point, add(ship.position, eyeFor(direction))))
  return direction
}

export function createLook() {
  let direction = null

  const turnTo = (ship, wanted) => {
    direction ??= rotate(ship.orientation, FORWARD)
    const away = angleBetween(direction, wanted)
    const share = away < 1e-4 ? 1 : Math.min(1, (QUICKNESS * STEP_SECONDS) / away)
    direction = rotate(slerp(lookRotation(direction), lookRotation(wanted), share), FORWARD)
    return { ...idleInput(), sight: { eye: eyeFor(direction), direction, leads: false } }
  }

  return {
    along: (ship, course) => turnTo(ship, normalize(course)),
    at: (ship, point) => turnTo(ship, directionTo(ship, point)),
    /** Whether the crosshair has arrived at a point. */
    isOn: (ship, point, tolerance = 0.05) => direction !== null && angleBetween(direction, directionTo(ship, point)) < tolerance,
  }
}
