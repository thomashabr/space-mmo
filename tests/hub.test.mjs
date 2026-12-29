import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HUB_RULES, ORE_PRICES } from '../src/sim/config.ts'
import { canDock, DOCK_SPOT, HUB, HUB_PRICES, moor } from '../src/sim/hub.ts'
import { add, distance, vec3 } from '../src/sim/math.ts'
import { sellCargo } from '../src/sim/shop.ts'
import { solidsOf } from '../src/sim/solids.ts'
import { clearTheSky, enter, fly } from './helpers.mjs'

const docked = (events) => events.filter(({ type }) => type === 'docked')

/** The player somewhere around the dock of the city, at rest. */
function visitor(offset) {
  const { world, id, ship } = enter(HUB)
  clearTheSky(world)
  const position = add(DOCK_SPOT, offset)
  Object.assign(ship, { position, lastPosition: position, velocity: vec3() })
  return { world, id, ship, pilot: world.pilots[id] }
}

test('whoever flies through the ring of the city has docked', () => {
  const game = visitor(vec3(0, 0, 40))
  assert.equal(docked(fly(game.world, game.id, {}, 0.1))[0]?.shipId, game.id)
})

test('from nearby a call is enough, from far away nobody answers', () => {
  const near = visitor(vec3(0, 0, HUB_RULES.callRange * 0.6))
  assert.equal(docked(fly(near.world, near.id, {}, 0.2)).length, 0)
  assert.ok(docked(fly(near.world, near.id, { trade: true }, 0.1)).length > 0)
  const far = visitor(vec3(0, 0, HUB_RULES.callRange * 1.4))
  assert.equal(docked(fly(far.world, far.id, { trade: true }, 0.1)).length, 0)
})

test('the berth is clear of the city and out of reach of the dock', () => {
  const { world, ship } = visitor(vec3(0, 0, 0))
  moor(ship)
  assert.ok(!canDock(world, ship))
  for (const { position, radius } of solidsOf(world)) assert.ok(distance(position, ship.position) > radius + 1500)
})

test('the city pays more than ore is worth elsewhere, and sells one kind of ore at a time if asked', () => {
  for (const ore of Object.keys(ORE_PRICES)) assert.ok(HUB_PRICES[ore] > ORE_PRICES[ore], ore)
  const { pilot } = visitor(vec3(0, 0, 0))
  Object.assign(pilot.cargo, { iron: 4, ice: 3 })
  const { money } = pilot
  assert.equal(sellCargo(pilot, HUB_PRICES, 'iron'), 4 * HUB_PRICES.iron)
  assert.deepEqual([pilot.cargo.iron, pilot.cargo.ice, pilot.money], [0, 3, money + 4 * HUB_PRICES.iron])
})

test('nothing surprises a pilot in front of the city', () => {
  const game = visitor(vec3(0, 0, HUB_RULES.callRange * 1.5))
  fly(game.world, game.id, {}, 40)
  assert.equal(game.world.ships.filter(({ team }) => team === 'pirate').length, 0)
})
