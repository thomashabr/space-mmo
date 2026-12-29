import { idleInput } from '../src/sim/flight.ts'
import { isGone } from '../src/sim/flotsam/breaking.ts'
import { vec3 } from '../src/sim/math.ts'
import { createPilot } from '../src/sim/pilot.ts'
import { isBroken } from '../src/sim/rocks.ts'
import { addShip } from '../src/sim/ships.ts'
import { addPlayer, createWorld, STEP_SECONDS, stepWorld } from '../src/sim/world.ts'

// What most tests of the rules need: a world, somebody in it and a way to let time pass.

export const steps = (seconds) => Math.round(seconds / STEP_SECONDS)

/** `pilot` overrides single fields of a newcomer. */
export function enter(place, { seed = 1, ...pilot } = {}) {
  const world = createWorld(seed, place)
  const id = addPlayer(world, { ...createPilot(), ...pilot })
  return { world, id, ship: world.ships.find((ship) => ship.id === id) }
}

/** The same at a certain time, for everything that depends on the war. `enter` always arrives in the very first hour. */
export function arrive(place, now, { seed = 1, ...pilot } = {}) {
  const world = Object.assign(createWorld(seed, place), { now })
  const id = addPlayer(world, { ...createPilot(), ...pilot })
  return { world, id, ship: world.ships.find((ship) => ship.id === id), pilot: world.pilots[id] }
}

/** Sends everybody else away and keeps others from coming. */
export function clearTheSky(world) {
  Object.assign(world, { ships: world.ships.filter((ship) => ship.team === 'player'), brains: {}, squads: [], errands: {}, traffic: null })
}

/** One ship at the origin of the harbor, where nothing else moves, so a test measures only what it is about. */
export function emptyWorld(pilot) {
  const { world, id, ship } = enter('harbor', pilot)
  clearTheSky(world)
  plantFlotsam(world, [])
  ship.position = vec3()
  stepWorld(world, new Map())
  ship.position = vec3()
  return { world, id, ship }
}

/** Replaces the endless field by a few rocks that stay where the test has put them. */
export function plantRocks(world, rocks) {
  Object.defineProperty(world, 'rocks', { get: () => rocks.filter((rock) => !isBroken(world, rock)), set: () => {}, configurable: true })
}

/** The same for everything else that floats around. */
export function plantFlotsam(world, things) {
  Object.defineProperty(world, 'flotsam', { get: () => things.filter((one) => !isGone(world, one)), set: () => {}, configurable: true })
}

export function fly(world, id, input, seconds, onStep = () => {}) {
  const events = []
  for (let i = 0; i < steps(seconds); i++) {
    events.push(...stepWorld(world, new Map([[id, { ...idleInput(), ...input }]])))
    onStep(events)
  }
  return events
}

export function addDummy(world, position, velocity = vec3()) {
  const ship = addShip(world, { kind: 'vulture', team: 'pirate', level: 1, position, heading: vec3(1, 0, 0) })
  ship.velocity = velocity
  return ship
}
