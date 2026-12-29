import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DROPS, ROCKS } from '../src/sim/config.ts'
import { dropItem, scatter } from '../src/sim/drops.ts'
import { rocksInCell } from '../src/sim/fields.ts'
import { vec3 } from '../src/sim/math.ts'
import { HULLS, MAX_RANK, SALVAGE, upgradeFrom } from '../src/sim/parts.ts'
import { createPilot } from '../src/sim/pilot.ts'
import { isBroken } from '../src/sim/rocks.ts'
import { specOf } from '../src/sim/ships.ts'
import { acquire, canPay, improve, ranksOf, upgradeOf } from '../src/sim/shop.ts'
import { addDummy, emptyWorld, enter, fly, plantRocks } from './helpers.mjs'

const rockAhead = (radius, more = {}) => ({ id: `rock ${radius}`, kind: 'lumps', position: vec3(0, 0, -200 - radius), radius, ore: null, pieces: 0, ...more })
const STEP = 1 / 60
const of = (events, type) => events.filter((event) => event.type === type)
const sum = (drops, item) => drops.filter((drop) => drop.item === item).reduce((total, { amount }) => total + amount, 0)

/** Shoots at one rock until it breaks and says what came out. */
function crack(rock, pilot = {}) {
  const { world, id, ship } = emptyWorld(pilot)
  plantRocks(world, [rock])
  const before = { ...world.pilots[id] }
  const drops = []
  const events = fly(world, id, { fire: true }, 40, () => {
    if (drops.length === 0) drops.push(...world.drops.map((drop) => ({ ...drop })))
  })
  return { world, id, ship, before, drops, events }
}

test('a rock breaks under fire, the larger the later, and a mountain never does', () => {
  const secondsFor = (radius) => {
    const { events, world } = crack(rockAhead(radius))
    assert.equal(of(events, 'rockBroken').length, 1, `radius ${radius}`)
    return world.worn[`rock ${radius}`]
  }
  assert.ok(secondsFor(10) < secondsFor(25))
  const { events, world } = crack(rockAhead(ROCKS.mountain + 5))
  assert.equal(of(events, 'rockBroken').length, 0)
  assert.ok(of(events, 'rockHit').length > 20)
  assert.equal(world.drops.length, 0)
})

test('there is something in every rock: experience for sure, and ore or a diamond', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const { drops, events, before, world, id } = crack(rockAhead(12), { seed })
    assert.equal(of(events, 'rockBroken').length, 1)
    assert.ok(sum(drops, 'xp') > 0)
    assert.ok(sum(drops, 'iron') + sum(drops, 'carats') > 0, `nothing in the rock of seed ${seed}`)
    assert.ok(world.pilots[id].xp > before.xp, 'and it reaches the pilot')
  }
})

test('a rock that broke is gone for good', () => {
  const { world, id, ship } = enter('belt')
  const rock = world.rocks.find(({ radius }) => radius < 28)
  world.worn[rock.id] = 1e6
  world.surroundings = ''
  fly(world, id, {}, 0.05)
  assert.ok(isBroken(world, rock))
  assert.ok(!world.rocks.some((other) => other.id === rock.id))
  const [, x, y, z] = rock.id.split(' ').map(Number)
  assert.ok(rocksInCell('belt', x, y, z).some((other) => other.id === rock.id), 'the dice still roll the same')
  assert.ok(ship.alive)
})

test('a deposit gives everything to the drill and only a part of it to the guns', () => {
  const deposit = rockAhead(20, { ore: 'ice', pieces: 6 })
  const drilled = crack(deposit)
  assert.equal(drilled.world.pilots[drilled.id].cargo.ice, 6)
  assert.equal(of(drilled.events, 'rockBroken').length, 1, 'nothing holds an empty deposit together')

  const { world, id } = emptyWorld()
  plantRocks(world, [deposit])
  // An enemy nearby keeps the trigger busy with the guns.
  const guard = addDummy(world, vec3(0, 60, -700))
  fly(world, id, { fire: true }, 12, () => Object.assign(guard, { position: vec3(0, 60, -700), velocity: vec3(), hull: 100, shield: 100 }))
  assert.equal(world.pilots[id].cargo.ice, 3)
})

test('everything a wreck holds adds up, and what was earned finds its pilot from anywhere', () => {
  const { world, id, ship } = emptyWorld()
  const wreck = addDummy(world, vec3(0, 0, -4000))
  Object.assign(wreck, { level: 4, hull: 1, shield: 0 })
  world.projectiles.push({
    id: world.nextId++, kind: 'bolt', gun: null, team: 'player', ownerId: id, position: wreck.position, lastPosition: wreck.position,
    velocity: vec3(), life: 1, damage: 50, blast: 0, piercing: 0, homing: 0, discharge: null, dischargeIn: 0, targetId: null,
  })
  fly(world, id, {}, 0.05)
  assert.equal(sum(world.drops, 'xp'), 35 * 4)
  assert.equal(sum(world.drops, 'carats'), 45 * 4)
  assert.ok(sum(world.drops, 'scrap') >= 1)
  assert.equal(world.pilots[id].xp, 0, 'nothing is paid before it arrives')
  const events = fly(world, id, {}, 9)
  assert.equal(world.pilots[id].xp, 35 * 4)
  assert.equal(world.pilots[id].money, 45 * 4)
  assert.ok(of(events, 'collected').every(({ shipId }) => shipId === id))
  assert.ok(sum(world.drops, 'scrap') >= 1, 'materials wait where they are')
  ship.position = vec3(0, 0, -3950)
  fly(world, id, {}, 5)
  assert.ok(world.pilots[id].stock.scrap >= 1)
})

test('nobody is paid for what others have destroyed', () => {
  const { world, id } = emptyWorld()
  const wreck = addDummy(world, vec3(0, 0, -900))
  wreck.hull = 1
  wreck.shield = 0
  world.projectiles.push({
    id: world.nextId++, kind: 'bolt', gun: null, team: 'flock', ownerId: 12345, position: wreck.position, lastPosition: wreck.position,
    velocity: vec3(), life: 1, damage: 50, blast: 0, piercing: 0, homing: 0, discharge: null, dischargeIn: 0, targetId: null,
  })
  fly(world, id, {}, 0.05)
  assert.ok(!wreck.alive)
  assert.equal(sum(world.drops, 'xp') + sum(world.drops, 'carats'), 0)
  assert.ok(sum(world.drops, 'scrap') >= 1, 'but the scrap is for everybody')
})

test('whoever jumps away still gets what was on its way', () => {
  const { world, id } = emptyWorld()
  dropItem(world, 'carats', vec3(0, 0, 90_000), vec3(), 500, id)
  dropItem(world, 'scrap', vec3(0, 0, 90_000), vec3())
  const events = fly(world, id, { jumpTo: 'belt' }, STEP)
  events.push(...fly(world, id, {}, 14))
  assert.equal(world.place, 'belt')
  assert.equal(world.pilots[id].money, 500)
  assert.equal(world.pilots[id].stock.scrap, 0)
})
test('a full hold leaves ore outside but has always room for salvage', () => {
  const { world, id } = emptyWorld()
  world.pilots[id].cargo.iron = HULLS.ironclad.hold
  dropItem(world, 'iron', vec3(0, 0, -60), vec3())
  dropItem(world, 'coil', vec3(0, 0, -60), vec3())
  fly(world, id, {}, 4)
  assert.equal(world.pilots[id].stock.coil, 1)
  assert.equal(world.pilots[id].cargo.iron, HULLS.ironclad.hold)
  assert.equal(world.drops.length, 1)
  fly(world, id, {}, DROPS.lifeSeconds)
  assert.equal(world.drops.length, 0, 'and one day nobody comes back for it')
})

test('an amount is split into whole pieces that add up to it', () => {
  const { world } = emptyWorld()
  const wreck = { position: vec3(), velocity: vec3(), radius: 10 }
  scatter(world, 'carats', 100, 7, wreck)
  assert.equal(world.drops.length, 7)
  assert.equal(sum(world.drops, 'carats'), 100)
  scatter(world, 'xp', 2, 5, wreck)
  assert.equal(sum(world.drops, 'xp'), 2)
  assert.ok(world.drops.every(({ amount }) => Number.isInteger(amount) && amount > 0))
})

test('salvage makes a part better, one rank after another, until it is perfect', () => {
  const pilot = { ...createPilot(), xp: 1e6, money: 1e6, stock: { scrap: 500, coil: 100, seed: 20 } }
  const strength = () => specOf({ kind: pilot.fit.hull, level: 1, fit: pilot.fit, ranks: ranksOf(pilot) })
  const plain = strength()
  for (let rank = 1; rank < MAX_RANK; rank++) {
    const before = strength().gun.damage
    const cost = upgradeFrom(rank)
    const { money, stock } = structuredClone(pilot)
    assert.ok(canPay(pilot, upgradeOf(pilot, 'hail')))
    improve(pilot, 'hail')
    assert.ok(strength().gun.damage > before)
    assert.equal(pilot.money, money - cost.price)
    for (const item of SALVAGE) assert.equal(pilot.stock[item], stock[item] - cost[item])
  }
  assert.equal(upgradeOf(pilot, 'hail'), null)
  const { money } = pilot
  improve(pilot, 'hail')
  assert.equal(pilot.money, money, 'nobody pays for a perfect part')
  improve(pilot, 'tradewind')
  assert.ok(strength().maxSpeed > plain.maxSpeed)
  // Every part has a rank of its own.
  acquire(pilot, 'thunder')
  assert.equal(ranksOf(pilot).gun, 1)
  assert.equal(upgradeOf(pilot, 'vela'), null, 'paint cannot get any better')
  assert.equal(upgradeOf(pilot, 'lightning'), null, 'nor can what belongs to somebody else')
})

test('nobody improves anything without the salvage for it', () => {
  const pilot = { ...createPilot(), money: 1e6, stock: { scrap: 7, coil: 0, seed: 0 } }
  improve(pilot, 'hail')
  assert.deepEqual(pilot.ranks, {})
  assert.equal(pilot.stock.scrap, 7)
})
