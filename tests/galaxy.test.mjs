import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findLandmark, GALAXY_POLE, PLACE_IDS, PLACES, PLANET_IDS, PLANETS, SYSTEM_IDS, SYSTEMS, systemOf, towardsStar, towardsSystem } from '../src/sim/atlas.ts'
import { guideOf } from '../src/sim/guidance.ts'
import { angleBetween, distance, dot, lengthOf, normalize, sub, vec3 } from '../src/sim/math.ts'
import { nextStop, towardsStarOf, wayBetween } from '../src/sim/routes.ts'
import { noseOf } from '../src/sim/targeting.ts'
import { systemPosition } from '../src/sim/travel.ts'
import { STEP_SECONDS } from '../src/sim/world.ts'
import { emptyWorld, enter, fly } from './helpers.mjs'

const jump = (world, id, to, seconds, onStep) => [...fly(world, id, { jumpTo: to }, STEP_SECONDS), ...fly(world, id, {}, seconds, onStep)]

test('every place and every planet belongs to exactly one system', () => {
  assert.deepEqual(SYSTEM_IDS.flatMap((id) => SYSTEMS[id].places).toSorted(), PLACE_IDS.toSorted())
  assert.deepEqual(SYSTEM_IDS.flatMap((id) => SYSTEMS[id].planets).toSorted(), PLANET_IDS.toSorted())
  for (const place of PLACE_IDS) {
    const { planet } = PLACES[place]
    assert.ok(!planet || SYSTEMS[systemOf(place)].planets.includes(planet), `${place} lies next to a planet of another star`)
  }
  for (const id of SYSTEM_IDS) assert.ok(SYSTEMS[id].places.length > 0, `nobody can land in ${id}`)
})

test('every cruise arrives and keeps clear of the star and the planets', () => {
  for (const system of SYSTEM_IDS) {
    const { places, planets, starRadius } = SYSTEMS[system]
    const bodies = planets.map((id) => ({ position: PLANETS[id].position, radius: PLANETS[id].radius * 1.5 }))
    bodies.push({ position: vec3(), radius: starRadius * 3 })
    for (const from of places) {
      for (const to of places) {
        if (from === to) continue
        const { world, id, ship } = enter(from)
        const events = jump(world, id, to, 18, () => {
          const position = systemPosition(world, ship)
          for (const body of bodies) assert.ok(distance(position, body.position) > body.radius, `${from} to ${to} flies through something`)
        })
        assert.equal(world.place, to)
        assert.equal(ship.jump, null)
        assert.ok(events.some((event) => event.type === 'arrived' && event.place === to))
      }
    }
  }
})

test('a hyperjump leaves towards the other star and ends right in front of the place', () => {
  const open = SYSTEM_IDS.filter((id) => id !== 'maw').map((id) => SYSTEMS[id].places[0])
  open.forEach((from, i) => {
    const to = open[(i + 1) % open.length]
    assert.equal(wayBetween(from, to), 'hyperjump')
    const { world, id, ship } = enter(from)
    let course = null
    jump(world, id, to, 14, (events) => {
      if (!course && events.at(-1)?.type === 'jumpLaunched') course = noseOf(ship)
    })
    // The planet may be in the way, then the ship passes it first.
    assert.ok(angleBetween(course, towardsStarOf(from, to)) < 1.1, `${from} to ${to} leaves in a wrong direction`)
    assert.equal(world.place, to)
    assert.equal(ship.jump, null)
    assert.ok(distance(ship.position, PLACES[to].arrival.position) < 1200)
    assert.ok(angleBetween(noseOf(ship), PLACES[to].arrival.heading) < 0.1)
  })
})

test('no planet stands between a place and its star', () => {
  for (const place of PLACE_IDS) {
    const { position } = PLACES[place]
    const { planets, starRadius } = SYSTEMS[systemOf(place)]
    const range = lengthOf(position)
    for (const id of planets) {
      const offset = sub(PLANETS[id].position, position)
      if (lengthOf(offset) > range) continue
      const size = Math.asin(PLANETS[id].radius / lengthOf(offset)) + Math.asin(starRadius / range)
      assert.ok(angleBetween(offset, towardsStar(position)) > size + 0.03, `${id} covers the star at ${place}`)
    }
  }
})

test('the only way to the black hole leads through the gate in the harbor', () => {
  assert.equal(nextStop('reef', 'graveyard'), 'harbor')
  assert.equal(nextStop('harbor', 'graveyard'), 'graveyard')
  assert.equal(nextStop('graveyard', 'reef'), 'harbor')

  const dark = enter('harbor')
  jump(dark.world, dark.id, 'graveyard', 1)
  assert.equal(dark.ship.jump, null, 'a ruin leads nowhere')

  const { world, id, ship } = enter('harbor')
  world.gate = 1
  jump(world, id, 'graveyard', 13)
  assert.equal(world.place, 'graveyard')
  assert.ok(distance(ship.position, PLACES.graveyard.arrival.position) < 600)
  jump(world, id, 'belt', 13)
  assert.equal(world.place, 'harbor', 'and back the same way')
})

/** Flies straight through the gate in the harbor and counts how often it noticed. */
function passagesThrough(gate) {
  const { world, id, ship } = emptyWorld()
  const { position } = findLandmark('harbor', 'gate')
  world.gate = gate
  ship.position = { ...position, z: position.z + 200 }
  const passed = fly(world, id, { throttle: 0.5 }, 8).filter((event) => event.type === 'gatePassed').length
  return { passed, place: world.place }
}

test('whoever flies through a gate that shines comes out on the other side', () => {
  assert.deepEqual(passagesThrough(0), { passed: 0, place: 'harbor' }, 'a ruin is only a ruin')
  assert.deepEqual(passagesThrough(1), { passed: 1, place: 'graveyard' })
})

test('other stars stand in the band of the galaxy, as far from each other as on the map', () => {
  for (const from of SYSTEM_IDS) {
    const others = SYSTEM_IDS.filter((id) => id !== from)
    const onMap = (id) => normalize(sub(SYSTEMS[id].position, SYSTEMS[from].position))
    for (const id of others) {
      assert.ok(Math.abs(dot(towardsSystem(from, id), GALAXY_POLE)) < 0.01, `${id} floats above the galaxy`)
      const apart = angleBetween(towardsSystem(from, id), towardsSystem(from, others[0]))
      assert.ok(Math.abs(apart - angleBetween(onMap(id), onMap(others[0]))) < 1e-3, `${id} is not where the map says`)
    }
  }
})

test('the guide points at the star first, then at the place and never into a closed system', () => {
  const { world, ship } = enter('harbor')
  const goal = { type: 'gather', place: 'shore', item: 'glass', amount: 8 }
  const far = guideOf(world, ship, goal)
  assert.equal(far.type, 'star')
  assert.ok(far.distance > 5 && far.distance < 60, 'thousands of light years')
  assert.ok(angleBetween(far.direction, towardsSystem('jewelbox', 'campfire')) < 1e-6)

  const near = enter('teahouse')
  assert.equal(guideOf(near.world, near.ship, goal).type, 'place')

  const raid = { type: 'raid', place: 'graveyard' }
  assert.equal(guideOf(near.world, near.ship, raid).place, 'harbor')
  assert.equal(guideOf(world, ship, raid).type, 'gate')
})
