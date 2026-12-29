import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mooringOf } from '../src/sim/battlefield.ts'
import { WAR } from '../src/sim/config.ts'
import { idleInput } from '../src/sim/flight.ts'
import { distance } from '../src/sim/math.ts'
import { stepWorld } from '../src/sim/world.ts'
import { arrive, steps } from './helpers.mjs'

/** Arrives in a battle and waits until the commander asks for exactly this. */
function receive(kind) {
  for (let seed = 1; seed < 40; seed++) {
    const { world, id, ship } = arrive('tinderbox', 0, { faction: 'vela', xp: 4000, seed })
    for (let i = 0; i < steps(WAR.orders.first + 1); i++) keepAlive(world, id, ship)
    if (world.war.order?.kind === kind) return { world, id, ship }
  }
  throw new Error(`Nobody has ever asked for ${kind}.`)
}

function keepAlive(world, id, ship) {
  Object.assign(ship, { shield: 1e6, hull: 1e6 })
  return stepWorld(world, new Map([[id, idleInput()]]))
}

/** Lets time pass until the order is closed. */
function waitForVerdict({ world, id, ship }, onStep = () => {}) {
  for (let i = 0; i < steps(100); i++) {
    onStep()
    const verdict = keepAlive(world, id, ship).find(({ type }) => type === 'orderClosed')
    if (verdict) return verdict
  }
  throw new Error('The order was never closed.')
}

const shipsOf = (world) => world.ships.filter(({ id }) => world.war.order?.shipIds.includes(id))

test('bombers head for our flagship, and it counts for us if they never arrive', () => {
  const battle = receive('bombers')
  const { world } = battle
  const home = mooringOf(world, 'vela')
  const [bomber] = shipsOf(world)
  const before = distance(bomber.position, home)
  for (let i = 0; i < steps(3); i++) keepAlive(world, battle.id, battle.ship)
  assert.ok(distance(bomber.position, home) < before - 150, 'they are on their way')
  const verdict = waitForVerdict(battle, () => {
    for (const ship of shipsOf(world)) ship.alive = false
  })
  assert.equal(verdict.hasWon, true)
})

test('bombers nobody stops get through and leave', () => {
  const battle = receive('bombers')
  const { world } = battle
  const score = world.war.scores.mara
  const verdict = waitForVerdict(battle, () => {
    for (const ship of shipsOf(world)) Object.assign(ship, { shield: 1e6, hull: 1e6 })
  })
  assert.equal(verdict.hasWon, false)
  assert.ok(world.war.scores.mara >= Math.min(WAR.goal, score + WAR.orders.points))
  assert.ok(world.war.order === null && world.war.nextOrder > 0)
})

test('an ace who survives until the time is up counts for the others', () => {
  const battle = receive('ace')
  const verdict = waitForVerdict(battle, () => {
    for (const ship of shipsOf(battle.world)) Object.assign(ship, { shield: 1e6, hull: 1e6 })
  })
  assert.equal(verdict.hasWon, false)
})

test('a damaged ship that lives long enough is saved', () => {
  const battle = receive('rescue')
  const verdict = waitForVerdict(battle, () => {
    for (const ship of shipsOf(battle.world)) ship.hull = 1e6
  })
  assert.equal(verdict.hasWon, true)
})
