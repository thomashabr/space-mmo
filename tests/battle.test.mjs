import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WAR } from '../src/sim/config.ts'
import { idleInput } from '../src/sim/flight.ts'
import { FACTORY_FIT } from '../src/sim/parts.ts'
import { FACTIONS } from '../src/sim/war.ts'
import { stepWorld } from '../src/sim/world.ts'
import { createAutopilot } from './autopilot.mjs'
import { arrive, steps } from './helpers.mjs'

// Whole battles from the first shot to the last. They take a while.

const HOUR = 3600

/** Lets a battle run until it is decided and says how long that took. */
function fight(place, now, pilot, decide) {
  const { world, id } = arrive(place, now, { xp: 4000, ...pilot })
  let step = 0
  while (step < steps(WAR.clashSeconds + WAR.breachSeconds) && !['won', 'lost'].includes(world.war.stage)) {
    stepWorld(world, new Map([[id, decide(world, id)]]))
    step += 1
  }
  return { stage: world.war.stage, seconds: step / 60, pilot: world.pilots[id] }
}

for (const faction of FACTIONS) {
  test(`without a pilot who fights ${faction} loses`, () => {
    const { stage, seconds } = fight('crescendo', HOUR, { faction, seed: 5 }, idleInput)
    assert.equal(stage, 'lost')
    assert.ok(seconds > 180, 'nobody could turn that around in time')
  })

  test(`one good pilot turns the battle around for ${faction}`, () => {
    const gear = { fit: { ...FACTORY_FIT, gun: 'hail' }, parts: ['hail'], ranks: { hail: 2, ironclad: 2 } }
    const { stage, seconds, pilot } = fight('tinderbox', 0, { faction, seed: 3, ...gear }, createAutopilot())
    assert.equal(stage, 'won')
    assert.ok(seconds > 150, 'a war should not be over before anybody has noticed it')
    assert.equal(pilot.battles.campfire.winner, faction)
  })
}
