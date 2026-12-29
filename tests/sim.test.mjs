import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PLACES } from '../src/sim/atlas.ts'
import { HEAT, SHIPS } from '../src/sim/config.ts'
import { rocksInCell } from '../src/sim/fields.ts'
import { speedOf } from '../src/sim/flight.ts'
import { guideOf } from '../src/sim/guidance.ts'
import { distance, lengthOf, RIGHT, rotate, scale, vec3 } from '../src/sim/math.ts'
import { isSealed, partsOf } from '../src/sim/mounts.ts'
import { HULLS } from '../src/sim/parts.ts'
import { createPilot, loadOf } from '../src/sim/pilot.ts'
import { STORY } from '../src/sim/quests.ts'
import { noseOf } from '../src/sim/targeting.ts'
import { addPlayer, createWorld, STEP_SECONDS, stepWorld } from '../src/sim/world.ts'
import { createAutopilot } from './autopilot.mjs'
import { addDummy, emptyWorld, enter, fly, plantRocks, steps } from './helpers.mjs'

test('the stick turns the nose the way a pilot expects', () => {
  const right = emptyWorld()
  fly(right.world, right.id, { yaw: 1 }, 0.5)
  assert.ok(noseOf(right.ship).x > 0.2, 'yaw 1 must turn right')

  const up = emptyWorld()
  fly(up.world, up.id, { pitch: 1 }, 0.5)
  assert.ok(noseOf(up.ship).y > 0.2, 'pitch 1 must raise the nose')

  const rolled = emptyWorld()
  fly(rolled.world, rolled.id, { roll: 1 }, 0.3)
  assert.ok(rotate(rolled.ship.orientation, RIGHT).y < -0.2, 'roll 1 must drop the right wing')
})

test('wings return to the horizon once the pilot lets go', () => {
  const { world, ship, id } = emptyWorld()
  fly(world, id, { roll: 1 }, 0.5)
  fly(world, id, {}, 5)
  assert.ok(Math.abs(rotate(ship.orientation, RIGHT).y) < 0.03)
})

test('throttle, brake and boost reach their configured speeds', () => {
  const spec = SHIPS.ironclad
  for (const [input, expected, seconds] of [
    [{ throttle: 1 }, spec.maxSpeed, 4],
    [{ throttle: -1 }, -spec.brakeSpeed, 4],
    [{}, 0, 6],
    [{ boost: true }, spec.boostSpeed, 3.5],
  ]) {
    const { world, ship, id } = emptyWorld()
    fly(world, id, input, seconds)
    assert.ok(Math.abs(speedOf(ship) - expected) < 1 + expected * 0.03, `${JSON.stringify(input)}: ${speedOf(ship)}`)
  }
})

test('boost runs out and needs a pause before it works again', () => {
  const { world, ship, id } = emptyWorld()
  fly(world, id, { boost: true }, 6)
  assert.equal(ship.boosting, false)
  assert.equal(ship.boostExhausted, true)
  fly(world, id, {}, 3)
  fly(world, id, { boost: true }, 0.1)
  assert.equal(ship.boosting, true)
})

test('aiming at the lead point hits a crossing target', () => {
  const { world, ship, id } = emptyWorld()
  const target = addDummy(world, vec3(-120, 0, -500), vec3(150, 0, 0))
  const events = fly(world, id, { fire: true, aimAssist: 1 }, 0.8)
  assert.ok(events.some((event) => event.type === 'shipHit' && event.shipId === target.id))
  assert.ok(ship.energy < SHIPS.ironclad.energy)
})

test('a locked missile follows its target and explodes on it', () => {
  const { world, id } = emptyWorld()
  const target = addDummy(world, vec3(40, 20, -700), vec3(60, 0, 0))
  fly(world, id, {}, 1)
  const events = [...fly(world, id, { missile: true }, 0.1), ...fly(world, id, {}, 5)]
  assert.equal(events.filter((event) => event.type === 'missileFired').length, 1)
  assert.ok(events.some((event) => event.type === 'shipHit' && event.shipId === target.id))
})

test('flying into a rock bounces the ship off instead of through', () => {
  const { world, ship, id } = emptyWorld()
  const rock = { id: 'test', kind: 'lumps', position: vec3(0, 0, -400), radius: 80, ore: null, pieces: 0 }
  plantRocks(world, [rock])
  const events = fly(world, id, { throttle: 1 }, 2.4)
  assert.ok(events.some((event) => event.type === 'collision'))
  assert.ok(distance(ship.position, rock.position) >= rock.radius + SHIPS.ironclad.radius - 1)
})

test('a field of rocks has no end and never changes', () => {
  const { world, ship } = enter('belt')
  const { axis } = PLACES.belt.field
  const far = vec3(83000, 0, -61000)
  ship.position = vec3(far.x, -(far.x * axis.x + far.z * axis.z) / axis.y, far.z)
  stepWorld(world, new Map())
  assert.ok(world.rocks.length > 80, `only ${world.rocks.length} rocks`)
  assert.ok(world.rocks.some((rock) => rock.ore === 'iron'))
  assert.deepEqual(rocksInCell('belt', 7, 0, -9), rocksInCell('belt', 7, 0, -9))
})

test('a jump can be called off while the ship is turning', () => {
  const { world, ship, id } = emptyWorld()
  fly(world, id, { jumpTo: 'belt' }, STEP_SECONDS)
  assert.equal(ship.jump?.phase, 'align')
  const events = fly(world, id, { jumpTo: 'belt' }, STEP_SECONDS)
  assert.equal(ship.jump, null)
  assert.ok(events.some((event) => event.type === 'jumpCancelled'))
  assert.equal(world.place, 'harbor')
})

test('the same trigger mines a deposit until it is empty or the hold is full', () => {
  const { world, ship, id } = emptyWorld()
  const deposit = { id: 'test', kind: 'lumps', position: vec3(0, 0, -300), radius: 40, ore: 'ice', pieces: 5 }
  plantRocks(world, [deposit])
  fly(world, id, { fire: true }, 6)
  assert.equal(world.mined.test, 5)
  assert.equal(world.pilots[id].cargo.ice, 5)
  assert.equal(ship.depositId, null, 'an empty deposit must let the guns work again')

  world.pilots[id].cargo.ice = HULLS.ironclad.hold
  plantRocks(world, [{ ...deposit, id: 'second', kind: 'lumps', position: vec3(0, 0, ship.position.z - 300) }])
  fly(world, id, { fire: true }, 6)
  assert.equal(loadOf(world.pilots[id].cargo), HULLS.ironclad.hold)
  assert.ok(world.drops.length > 0, 'ore that does not fit in stays outside')
})

test('the heart of a giant is sealed until all generators are gone', () => {
  const { world } = enter('nest')
  const parts = partsOf(world, world.giants[0].id)
  const heart = parts.find((part) => part.kind === 'heart')
  const generators = parts.filter((part) => part.kind === 'generator')
  assert.equal(generators.length, 3)
  for (const generator of generators) {
    assert.ok(isSealed(world, heart))
    generator.alive = false
  }
  assert.ok(!isSealed(world, heart))
})

test('close to the star a ship overheats unless it hides behind a rock', () => {
  const sunny = enter('forge')
  plantRocks(sunny.world, [])
  fly(sunny.world, sunny.id, {}, HEAT.secondsToOverheat * 0.5)
  assert.ok(sunny.ship.heat > 0.4)

  const towardsStar = scale(PLACES.forge.position, -1 / lengthOf(PLACES.forge.position))
  const { x, y, z } = sunny.ship.position
  plantRocks(sunny.world, [
    { id: 'shade', kind: 'lumps', position: vec3(x + towardsStar.x * 400, y + towardsStar.y * 400, z + towardsStar.z * 400), radius: 160, ore: null, pieces: 0 },
  ])
  sunny.ship.velocity = vec3()
  fly(sunny.world, sunny.id, {}, 1)
  assert.ok(sunny.ship.heat < 0.4, `still at ${sunny.ship.heat}`)
})

test('a destroyed ship loses its cargo on the spot and comes back', () => {
  const { world, ship, id } = emptyWorld()
  world.pilots[id].cargo.iron = 9
  ship.alive = false
  const events = fly(world, id, {}, 4)
  assert.ok(events.some((event) => event.type === 'shipRespawned'))
  assert.ok(ship.alive)
  assert.equal(world.drops.filter((drop) => drop.item === 'iron').length + world.pilots[id].cargo.iron, 9)
})

/** Plays until the pilot has finished so many quests, or gives up. */
function play(seed, wantedQuests, minutes) {
  const world = createWorld(seed)
  const id = addPlayer(world, createPilot())
  const autopilot = createAutopilot()
  const seen = new Set()
  let quests = 0
  for (let i = 0; i < steps(minutes * 60) && quests < wantedQuests; i++) {
    for (const event of stepWorld(world, new Map([[id, autopilot(world, id)]]))) {
      seen.add(event.type)
      if (event.type === 'questFinished') quests += 1
    }
    for (const ship of world.ships) {
      assert.ok(Number.isFinite(ship.position.x + ship.orientation.w + ship.velocity.z), `NaN at step ${i}`)
    }
  }
  return { world, pilot: world.pilots[id], seen, quests }
}

const record = (seed) => JSON.stringify(play(seed, Infinity, 1.5).world)

test('the same seed replays the same flight', () => {
  assert.equal(record(7), record(7))
  assert.notEqual(record(7), record(8))
})

test('the story can be finished and contracts follow', () => {
  const { world, pilot, seen, quests } = play(3, STORY.length + 2, 40)
  assert.equal(quests, STORY.length + 2)
  assert.equal(pilot.chapter, STORY.length)
  assert.equal(world.gate, 1)
  stepWorld(world, new Map())
  assert.ok(pilot.contract)
  assert.ok(world.projectiles.length < 300)
  for (const type of ['enemiesAlerted', 'shieldDown', 'heartExposed', 'giantDestroyed', 'gateLit', 'gatePassed', 'spoilsTaken', 'levelUp', 'collected']) {
    assert.ok(seen.has(type), `never happened: ${type}`)
  }
})

/** How many pirates are in the belt twelve seconds after all of them were destroyed. */
function piratesAfter(goal) {
  const { world, id } = enter('belt', { chapter: STORY.length, contract: { id: 'patrol', goal, xp: 1, pay: 1 } })
  for (const ship of world.ships) if (ship.id !== id) ship.alive = false
  fly(world, id, {}, 12)
  return world.ships.filter((ship) => ship.team === 'pirate').length
}

test('new pirates jump in for whoever was hired to hunt where nobody is left', () => {
  const { guards } = PLACES.belt
  assert.equal(piratesAfter({ type: 'hunt', place: 'belt', amount: 3 }), guards.flatMap(({ crew }) => crew).length)
  // Everybody else has their peace for a while.
  assert.equal(piratesAfter({ type: 'gather', place: 'belt', item: 'iron', amount: 9 }), 0)
})

test('the guide leads to another place first and then to the nearest deposit', () => {
  const { world, ship } = enter('harbor')
  const goal = { type: 'gather', place: 'belt', item: 'iron', amount: 12 }
  const away = guideOf(world, ship, goal)
  assert.equal(away.type, 'place')
  assert.equal(away.place, 'belt')
  assert.ok(away.distance > 1000, 'the belt lies thousands of kilometers away')

  const there = enter('belt')
  const spot = guideOf(there.world, there.ship, goal)
  assert.equal(spot.type, 'spot')
  const rock = there.world.rocks.find(({ position }) => position === spot.position)
  assert.equal(rock.ore, 'iron')
  assert.ok(there.world.rocks.every((other) => other.ore !== 'iron' || distance(other.position, there.ship.position) - other.radius >= spot.distance - 1e-6))
})

test('the guide shows generators first and the heart once it lies open', () => {
  const { world, ship } = enter('nest')
  const goal = { type: 'gather', place: 'nest', item: 'spark', amount: 1 }
  const partAt = ({ position }) => world.ships.find((other) => other.mount && other.position === position)
  assert.equal(partAt(guideOf(world, ship, goal)).kind, 'generator')
  for (const part of partsOf(world, world.giants[0].id)) if (part.kind === 'generator') part.alive = false
  assert.equal(partAt(guideOf(world, ship, goal)).kind, 'heart')
})
