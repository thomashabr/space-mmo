import assert from 'node:assert/strict'
import { test } from 'node:test'
import { damageShip } from '../src/sim/combat.ts'
import { ORE_PRICES } from '../src/sim/config.ts'
import { buyPlan, craft, CRAFTABLE, craftOf, findPlan, MATERIALS, planPriceOf, RECIPES, refine, REFINING, sourcesOf } from '../src/sim/craft.ts'
import { settleBounty } from '../src/sim/encounters/index.ts'
import { STORY } from '../src/sim/quests.ts'
import { play } from '../src/sim/encounters/scenes.ts'
import { offerOf, SALVAGE } from '../src/sim/parts.ts'
import { createPilot, createTycoon, xpAt } from '../src/sim/pilot.ts'
import { rankOf } from '../src/sim/shop.ts'
import { amountOf, canTake, dealsAt, isTaken, take } from '../src/sim/trading-floor.ts'
import { enter, fly } from './helpers.mjs'

const poor = (more = {}) => ({ ...createPilot(), chapter: 99, ...more })
const holding = (cargo) => poor({ cargo: { ...createPilot().cargo, ...cargo } })

test('ore becomes material, except what the quest asks for', () => {
  const pilot = holding({ iron: 10, cobalt: 2, pearl: 3 })
  assert.deepEqual(refine(pilot), { plating: 22, optics: 0, coolant: 12 })
  assert.equal(pilot.cargo.iron, 0)
  const busy = { ...holding({ iron: 50 }), chapter: STORY.findIndex(({ goal }) => goal.item === 'iron') }
  refine(busy)
  assert.ok(busy.cargo.iron > 0 && busy.materials.plating === 50 - busy.cargo.iron)
})

test('a single kind of ore can be melted on its own', () => {
  const pilot = holding({ iron: 10, ice: 4 })
  refine(pilot, 'ice')
  assert.deepEqual([pilot.cargo.iron, pilot.cargo.ice, pilot.materials.coolant], [10, 0, 4])
})

test('a part needs a level, a blueprint and all of its ingredients', () => {
  const pilot = createPilot()
  assert.equal(craftOf(pilot, 'thunder'), 'locked')
  pilot.xp = xpAt(6)
  assert.equal(craftOf(pilot, 'thunder'), 'no plan')
  assert.ok(!buyPlan(pilot, 'thunder'))
  pilot.money = planPriceOf('thunder')
  assert.ok(buyPlan(pilot, 'thunder') && pilot.money === 0)
  assert.equal(craftOf(pilot, 'thunder'), 'lacking')
  assert.ok(!craft(pilot, 'thunder'))
  const { fee, plating, optics, coolant, scrap, coil, seed } = RECIPES.thunder
  Object.assign(pilot, { money: fee, materials: { plating, optics, coolant }, stock: { scrap, coil, seed } })
  assert.ok(craft(pilot, 'thunder'))
  assert.equal(craftOf(pilot, 'thunder'), 'owned')
  assert.deepEqual([pilot.fit.gun, rankOf(pilot, 'thunder'), pilot.money, pilot.materials.plating, pilot.stock.scrap], ['thunder', 2, 0, 0, 0])
})

test('building is cheaper than buying, but not for free', () => {
  const perPiece = Object.fromEntries(MATERIALS.map((one) => [one, Math.min(...sourcesOf(one).map((ore) => ORE_PRICES[ore] / REFINING[ore].amount))]))
  for (const part of CRAFTABLE) {
    const recipe = RECIPES[part]
    const cost = planPriceOf(part) + recipe.fee + MATERIALS.reduce((sum, one) => sum + recipe[one] * perPiece[one], 0)
    const share = cost / offerOf(part).price
    assert.ok(share > 0.25 && share < 0.75, `${part}: ${share.toFixed(2)}`)
    assert.ok(SALVAGE.every((one) => recipe[one] >= 0))
  }
})

test('a captain pays with carats and often with a blueprint', () => {
  let plans = 0
  for (let seed = 1; seed <= 12; seed++) {
    const { world, id, ship } = enter('edge', { ...createPilot(), xp: xpAt(5), chapter: 9, seed })
    play(world, ship, 'captain', [])
    const captain = world.ships.find((other) => other.id === world.bounty.shipId)
    assert.equal(captain.kind, 'condor')
    fly(world, id, {}, 1.5)
    const before = world.pilots[id].money
    const events = []
    damageShip(captain, 1e6, captain.position, id, events)
    settleBounty(world, events)
    const paid = events.find(({ type }) => type === 'bountyPaid')
    assert.equal(paid.money, 420 * captain.level)
    assert.equal(world.pilots[id].money, before + paid.money)
    assert.equal(world.bounty, null)
    if (paid.plan) plans += 1
    assert.equal(world.pilots[id].plans.length, paid.plan ? 1 : 0)
  }
  assert.ok(plans > 3 && plans < 12, `${plans}`)
})

test('nobody finds the same blueprint twice', () => {
  const { world, id } = enter('harbor', createTycoon())
  const pilot = world.pilots[id]
  for (let plan = findPlan(world, pilot); plan; plan = findPlan(world, pilot)) pilot.plans.push(plan)
  assert.equal(new Set(pilot.plans).size, CRAFTABLE.length)
  assert.equal(pilot.plans.length, CRAFTABLE.length)
})

test('the trading floor changes every hour and is the same for everybody', () => {
  assert.deepEqual(dealsAt(7), dealsAt(7))
  assert.notDeepEqual(dealsAt(7), dealsAt(8))
  for (let hour = 0; hour < 300; hour++) {
    for (const { gives, wants, gain } of dealsAt(hour)) {
      assert.ok(gives.amount >= 1 && wants.amount >= 1 && Number.isInteger(gives.amount) && Number.isInteger(wants.amount))
      assert.notEqual(gives.goods, wants.goods)
      assert.ok(gain > -0.35 && gain < 0.75, `${hour}: ${JSON.stringify(gives)} for ${JSON.stringify(wants)} is ${gain.toFixed(2)}`)
    }
  }
})

test('a deal swaps both sides once', () => {
  const pilot = createTycoon()
  const deal = dealsAt(3).find(({ wants }) => wants.goods === 'carats')
  const [money, had] = [pilot.money, amountOf(pilot, deal.gives.goods)]
  assert.ok(take(pilot, deal.id, 3))
  assert.equal(pilot.money, money - deal.wants.amount)
  assert.equal(amountOf(pilot, deal.gives.goods), had + deal.gives.amount)
  assert.ok(isTaken(pilot, deal, 3) && !canTake(pilot, deal, 3) && !take(pilot, deal.id, 3))
  assert.ok(!isTaken(pilot, deal, 4))
  const broke = createPilot()
  assert.ok(!take(broke, deal.id, 3))
})
