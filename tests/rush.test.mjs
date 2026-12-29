import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isOpen, openIn, PLACES, PLANETS, SYSTEM_IDS, SYSTEMS, systemOf } from '../src/sim/atlas.ts'
import { RUSH } from '../src/sim/config.ts'
import { CLANS } from '../src/sim/encounters/clans.ts'
import { isCaught } from '../src/sim/encounters/index.ts'
import { play } from '../src/sim/encounters/scenes.ts'
import { GRABBING, TABLES } from '../src/sim/encounters/tables.ts'
import { distance, lengthOf, normalize, sub } from '../src/sim/math.ts'
import { createTycoon } from '../src/sim/pilot.ts'
import { extentOf } from '../src/sim/rush.ts'
import { isPresent, specOf } from '../src/sim/ships.ts'
import { enter, fly } from './helpers.mjs'

const lookingAt = (ship, direction) => ({ sight: { eye: ship.position, direction: normalize(direction) } })
const press = (world, id, more = {}) => fly(world, id, { rush: true, ...more }, 1 / 60)
/** Peace for as long as the test takes. */
const keepQuiet = (world) => (world.chance = { next: 1e6, signal: null, last: null })

function setOff(place, options) {
  const flight = enter(place, { ...createTycoon(), ...options })
  press(flight.world, flight.id)
  fly(flight.world, flight.id, {}, RUSH.chargeSeconds + RUSH.leaveSeconds + 0.2)
  keepQuiet(flight.world)
  return flight
}

test('a rush leads out of a place into the open of the same system', () => {
  const { world, ship } = setOff('belt')
  assert.equal(world.place, openIn('jewelbox'))
  assert.equal(ship.rush.phase, 'fly')
  assert.ok(!isPresent(ship))
  assert.ok(distance(world.origin, PLACES.belt.position) < 40)
})

test('thinking better of it costs nothing', () => {
  const { world, id, ship } = enter('belt')
  press(world, id)
  fly(world, id, {}, RUSH.chargeSeconds / 2)
  press(world, id)
  assert.equal(ship.rush, null)
  assert.equal(world.place, 'belt')
})

test('the ship flies where the pilot looks and stops where they want', () => {
  const { world, id, ship } = setOff('edge')
  const from = world.origin
  const direction = normalize({ x: 0.3, y: 0.1, z: 1 })
  fly(world, id, lookingAt(ship, direction), 9)
  const way = sub(world.origin, from)
  assert.ok(lengthOf(way) > 400, `only ${Math.round(lengthOf(way))} km`)
  assert.ok(distance(normalize(way), direction) < 0.25)
  const before = world.origin
  press(world, id)
  fly(world, id, {}, RUSH.stopSeconds + 0.2)
  assert.equal(ship.rush, null)
  assert.ok(isPresent(ship) && isOpen(world.place))
  assert.ok(distance(world.origin, before) < 120)
})

test('whoever flies towards a place arrives there', () => {
  for (const system of SYSTEM_IDS.filter((one) => SYSTEMS[one].places.length > 1)) {
    const [start, goal] = SYSTEMS[system].places
    const { world, id, ship } = setOff(start)
    world.traffic = null
    for (let i = 0; i < 60 && world.place !== goal; i++) fly(world, id, lookingAt(ship, sub(PLACES[goal].position, world.origin)), 1)
    fly(world, id, {}, 6)
    assert.equal(world.place, goal, `${system}: ${world.place} ${JSON.stringify(ship.jump)}`)
    assert.equal(ship.jump, null)
  }
})

test('nobody flies into a planet, and nobody gets lost', () => {
  const { world, id, ship } = setOff('harbor')
  const { position, radius } = PLANETS.jade
  for (let i = 0; i < 600; i++) {
    fly(world, id, lookingAt(ship, sub(position, world.origin)), 1 / 30)
    assert.ok(distance(world.origin, position) > radius * 1.2)
  }
  fly(world, id, lookingAt(ship, { x: 0, y: 0, z: 1 }), 120)
  assert.ok(lengthOf(world.origin) < extentOf('jewelbox') * 1.8)
})

test('after some time something always turns up, and never too soon', () => {
  const pauses = []
  for (let seed = 1; seed <= 6; seed++) {
    const { world, id, ship } = enter('reef', { ...createTycoon(), seed })
    press(world, id)
    fly(world, id, {}, RUSH.chargeSeconds + RUSH.leaveSeconds + 0.2)
    let seconds = 0
    while (!world.chance.signal && seconds < 90) {
      fly(world, id, lookingAt(ship, { x: Math.sin(seconds / 9), y: 0, z: Math.cos(seconds / 9) }), 0.5)
      seconds += 0.5
    }
    pauses.push(seconds)
  }
  assert.ok(Math.min(...pauses) > 5 && Math.max(...pauses) < 60, pauses.join(' '))
  assert.ok(new Set(pauses).size > 3)
})

test('pirates pull a pilot out of the rush', () => {
  const { world, id, ship } = setOff('downbeat')
  world.chance.signal = { kind: 'ambush', left: 9 }
  const events = fly(world, id, lookingAt(ship, { x: 0, y: 0, z: 1 }), 6)
  assert.ok(events.some(({ type, kind }) => type === 'encountered' && kind === 'ambush'))
  assert.ok(world.ships.filter(({ clan }) => clan === 'metronome').length >= 2)
  assert.ok(!isCaught(world))
})

test('a signal nobody follows is gone after a while', () => {
  const { world, id, ship } = setOff('reef')
  world.chance.signal = { kind: 'cache', left: 3 }
  const events = fly(world, id, lookingAt(ship, { x: 0, y: 0, z: 1 }), 4)
  assert.ok(events.some(({ type }) => type === 'signalLost'))
  assert.equal(world.chance.signal, null)
})

test('every encounter of every system finds something to show', () => {
  for (const system of SYSTEM_IDS) {
    for (const kind of Object.keys(TABLES[system])) {
      const { world, id, ship } = setOff(SYSTEMS[system].places[0])
      world.chance.signal = { kind, left: 9 }
      if (!GRABBING.has(kind)) press(world, id)
      const events = fly(world, id, {}, 7)
      assert.ok(events.some(({ type }) => type === 'encountered'), `${kind} in ${system}`)
      const near = (one) => distance(one.position, ship.position) < 1400
      const count = world.ships.filter((other) => other.id !== id).length + world.flotsam.filter(near).length + world.rocks.filter(near).length
      assert.ok(count >= 2, `${kind} in ${system}: ${count}`)
      assert.equal(systemOf(world.place), system)
    }
  }
})

test('the clans differ from each other', () => {
  const { world, ship } = enter('harbor', createTycoon())
  play(world, ship, 'ambush', [])
  const pirate = world.ships.find(({ clan }) => clan)
  const fights = SYSTEM_IDS.map((clan) => {
    const { hull, shield, maxSpeed, gun } = specOf({ ...pirate, clan })
    return [hull, shield, maxSpeed, gun.damage, gun.interval].map(Math.round).join(' ')
  })
  assert.equal(new Set(fights).size, SYSTEM_IDS.length)
  for (const { crews } of Object.values(CLANS)) assert.ok(crews.length > 1)
})

test('newcomers are left in peace', () => {
  for (let seed = 1; seed < 5; seed++) {
    const { world, id } = enter('harbor', { seed, chapter: 0 })
    press(world, id)
    fly(world, id, {}, 60)
    assert.ok(!world.ships.some(({ clan, squadId }) => clan && squadId === null))
    assert.ok(!world.chance.signal || !GRABBING.has(world.chance.signal.kind))
  }
})

test('the same seed finds the same things', () => {
  const [first, second] = [enter('reef'), enter('reef')].map(({ world, id }) => {
    press(world, id)
    fly(world, id, {}, 60)
    return JSON.stringify([world.chance, world.ships.map(({ kind, position }) => [kind, position])])
  })
  assert.equal(first, second)
})
