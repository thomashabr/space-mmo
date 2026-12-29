import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PLACE_IDS, PLACES } from '../src/sim/atlas.ts'
import { cellsAround } from '../src/sim/cells.ts'
import { TANKS } from '../src/sim/config.ts'
import { DOCKS, laneAlong } from '../src/sim/docks.ts'
import { rocksInCell } from '../src/sim/fields.ts'
import { isGone } from '../src/sim/flotsam/breaking.ts'
import { GROUP_REACH, GROUPS } from '../src/sim/flotsam/groups.ts'
import { flotsamInCell, whereabouts } from '../src/sim/flotsam/index.ts'
import { FLOTSAM } from '../src/sim/flotsam/kinds.ts'
import { addScaled, distance, dot, lengthOf, normalize, segmentSphereEntry, sub, vec3 } from '../src/sim/math.ts'
import { addShip } from '../src/sim/ships.ts'
import { landmarkSolids } from '../src/sim/solids.ts'
import { isBattlefield } from '../src/sim/war.ts'
import { addDummy, emptyWorld, enter, fly, plantFlotsam } from './helpers.mjs'

const thingsAround = (place, center, reach) => [...cellsAround(place, center, reach)].flatMap((cell) => flotsamInCell(place, cell))
const rocksAround = (place, center, reach) => [...cellsAround(place, center, reach)].flatMap((cell) => rocksInCell(place, ...cell))
const drifting = PLACE_IDS.filter((place) => PLACES[place].drift)
const of = (events, type) => events.filter((event) => event.type === type)

/** One thing where a test needs it, at rest. */
function thing(kind, position, size = FLOTSAM[kind].size[0], id = kind) {
  const { core, soft = false } = FLOTSAM[kind]
  return { id, thing: kind, home: position, position, size, radius: size * core, yields: soft, facing: { x: 0, y: 0, z: 0, w: 1 }, spin: vec3(), beat: 0, tint: 0 }
}

test('something floats around in every place, except where a battle, a boss or the city needs the room', () => {
  for (const place of PLACE_IDS) {
    const things = thingsAround(place, PLACES[place].arrival.position, 2600)
    if (isBattlefield(place) || ['graveyard', 'chandelier'].includes(place)) assert.equal(things.length, 0, place)
    else assert.ok(things.length > 25, `${place} has only ${things.length}`)
  }
})

test('the same things are found again on every visit, each of them only once', () => {
  for (const place of ['belt', 'reef', 'topshelf']) {
    const [once, twice] = [0, 0].map(() => thingsAround(place, vec3(900, 0, -4000), 2600))
    assert.deepEqual(once, twice)
    assert.equal(new Set(once.map(({ id }) => id)).size, once.length)
  }
})

test('whoever arrives sees something else than rocks right away', () => {
  for (const place of drifting) {
    const { position, heading } = PLACES[place].arrival
    const inView = thingsAround(place, position, 1800).filter((one) => {
      const way = sub(one.position, position)
      return dot(normalize(way), normalize(heading)) > 0.8 && one.size / lengthOf(way) > 0.008
    })
    assert.ok(inView.length >= 3, `${place}: ${inView.length}`)
  }
})

test('nothing floats inside of a rock or a landmark, not even on its rounds', () => {
  for (const place of drifting) {
    const center = PLACES[place].arrival.position
    const solids = [...rocksAround(place, center, 3400), ...landmarkSolids(place)]
    for (const one of thingsAround(place, center, 2400)) {
      const { roam } = FLOTSAM[one.thing]
      for (const share of roam ? [0, 0.13, 0.37, 0.5, 0.81] : [0]) {
        const position = whereabouts(one, share * (roam?.seconds ?? 0))
        const other = solids.find((solid) => distance(solid.position, position) < solid.radius + one.radius)
        assert.equal(other, undefined, `${one.id} (${one.thing}) in ${other?.id ?? 'a landmark'}`)
      }
    }
  }
})

test('traders never meet anything on their way past a station', () => {
  for (const place of drifting) {
    for (const station of PLACES[place].landmarks.filter(({ kind }) => kind === 'station')) {
      const things = thingsAround(place, station.position, 3000)
      for (const [dock] of DOCKS.entries()) {
        const { start, course, leaveAfter } = laneAlong(station, dock)
        const end = addScaled(start, course, leaveAfter)
        assert.ok(things.every((one) => segmentSphereEntry(start, end, one.position, one.radius + 30) === null), `${place} ${dock}`)
      }
    }
  }
})

test('groups stay together, whatever the dice say', () => {
  for (const [name, gather] of Object.entries(GROUPS)) {
    for (let randomState = 1; randomState < 60; randomState++) {
      const members = gather({ randomState })
      assert.ok(members.length >= 2, name)
      for (const { offset, size, thing: kind } of members) {
        assert.ok(lengthOf(offset) <= GROUP_REACH, `${name} reaches ${lengthOf(offset).toFixed(0)}`)
        const [least, most] = FLOTSAM[kind].size
        assert.ok(size === undefined || (size >= least * 0.8 && size <= most * 1.25), `${name}: a ${kind} of ${size}`)
      }
    }
  }
})

test('everything breaks under fire, leaves something behind and is gone for good', () => {
  for (const kind of Object.keys(FLOTSAM)) {
    const { world, id } = emptyWorld({ level: 20, seed: 4 })
    const target = thing(kind, vec3(0, 0, -420), FLOTSAM[kind].size[1])
    // The living have to hold still for this.
    Object.defineProperty(target, 'position', { get: () => target.home, set: () => {} })
    plantFlotsam(world, [target])
    const before = { ...world.pilots[id] }
    const events = fly(world, id, { fire: true }, 20)
    assert.equal(of(events, 'flotsamBroken').length, 1, kind)
    assert.ok(of(events, 'flotsamHit').length > 0, kind)
    assert.ok(isGone(world, target), kind)
    assert.ok(world.pilots[id].xp > before.xp, `${kind} teaches something`)
    assert.ok(world.pilots[id].money > before.money, `${kind} is worth something`)
  }
})

test('what broke in the endless space does not come back', () => {
  const { world, id } = enter('belt')
  const crate = world.flotsam.find((one) => one.thing === 'crate')
  world.worn[crate.id] = 1e6
  world.surroundings = ''
  fly(world, id, {}, 0.05)
  assert.ok(world.flotsam.length > 10)
  assert.ok(!world.flotsam.some((one) => one.id === crate.id))
})

test('one tank sets off the next, one after the other', () => {
  const { world, id } = emptyWorld()
  const row = [0, 1, 2, 3].map((i) => thing('fuel', vec3(0, 0, -900 - i * 150), 12, `tank ${i}`))
  plantFlotsam(world, [...row, thing('fuel', vec3(0, 0, -2400), 12, 'far away')])
  world.fuses.push({ id: 'tank 0', seconds: 0.1, shipId: id })
  const seconds = []
  fly(world, id, {}, 4, (events) => {
    if (of(events, 'tankExploded').length > seconds.length) seconds.push(world.time)
  })
  assert.equal(seconds.length, 4)
  assert.ok(seconds.every((second, i) => i === 0 || second > seconds[i - 1] + 0.1), String(seconds))
  assert.ok(world.flotsam.some((one) => one.id === 'far away'))
})

const health = (one) => one.hull + one.shield

test('an exploding tank hurts enemies and whoever stands too close, but nobody who only passes by', () => {
  const { world, id, ship } = emptyWorld()
  const tank = thing('fuel', vec3(0, 0, -60), 12)
  plantFlotsam(world, [tank])
  const enemy = addDummy(world, vec3(60, 0, -60))
  const trader = addShip(world, { kind: 'magpie', team: 'flock', level: 1, position: vec3(-90, 0, -90), heading: vec3(1, 0, 0) })
  const before = [ship, enemy, trader].map(health)
  world.fuses.push({ id: tank.id, seconds: 0, shipId: id })
  const events = fly(world, id, {}, 0.05)
  assert.equal(of(events, 'tankExploded').length, 1)
  assert.ok(health(ship) < before[0], 'the pilot')
  assert.ok(health(enemy) < before[1], 'the pirate')
  assert.equal(health(trader), before[2], 'the trader')
  assert.ok(ship.alive, 'one tank does not kill a healthy ship')
  assert.ok(TANKS.reach > 150)
})

/** Flies into something at full speed. */
function ram(kind, size) {
  const { world, id, ship } = emptyWorld()
  const target = thing(kind, vec3(0, 0, -160), size)
  plantFlotsam(world, [target])
  ship.velocity = vec3(0, 0, -170)
  const events = fly(world, id, { throttle: 1 }, 1.6)
  return { events, gone: isGone(world, target), passed: ship.position.z < -190 }
}

test('ships break what is weaker, bounce off what is not and fly through what yields', () => {
  const crate = ram('crate')
  assert.ok(crate.gone && crate.passed, 'a crate gives way')
  assert.equal(of(crate.events, 'flotsamBroken').length, 1)
  const hulk = ram('hulk', 74)
  assert.ok(!hulk.gone && !hulk.passed, 'half a ship does not')
  assert.ok(of(hulk.events, 'collision').length > 0)
  const jelly = ram('jelly', 30)
  assert.ok(!jelly.gone && jelly.passed, 'a jelly lets everybody through')
  assert.equal(of(jelly.events, 'collision').length, 0)
})

test('the living go round and round and end where they began', () => {
  const manta = thing('manta', vec3(100, 20, -300))
  const { seconds, across } = FLOTSAM.manta.roam
  const stops = Array.from({ length: 40 }, (_, i) => whereabouts(manta, (i / 40) * seconds))
  assert.ok(distance(whereabouts(manta, 0), whereabouts(manta, seconds)) < 1e-6)
  assert.ok(Math.max(...stops.map((stop) => distance(stop, manta.home))) < across * 1.2)
  const { world, id } = enter('reef')
  const one = world.flotsam.find(({ thing: kind }) => kind === 'manta')
  const before = one.position
  fly(world, id, {}, 1)
  assert.ok(distance(world.flotsam.find((other) => other.id === one.id).position, before) > 5)
})
