import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findLandmark, PLACES } from '../src/sim/atlas.ts'
import { LANE, LAW, MAYDAY, ORE_PRICES, SHIPS, TRADE, TRAFFIC } from '../src/sim/config.ts'
import { DOCKS, laneAlong } from '../src/sim/docks.ts'
import { laneBy } from '../src/sim/lanes.ts'
import { buyerFor, marketAt } from '../src/sim/market.ts'
import { addScaled, distance, dot, lengthOf, sub, vec3 } from '../src/sim/math.ts'
import { addShip, specOf } from '../src/sim/ships.ts'
import { areHostile, canHurt } from '../src/sim/sides.ts'
import { solidsOf } from '../src/sim/solids.ts'
import { addSquad } from '../src/sim/squads.ts'
import { noseOf } from '../src/sim/targeting.ts'
import { sendTrader } from '../src/sim/traders.ts'
import { STEP_SECONDS, stepWorld } from '../src/sim/world.ts'
import { addDummy, clearTheSky, emptyWorld, enter, fly } from './helpers.mjs'

const of = (events, type) => events.filter((event) => event.type === type)

/** A trader on a straight lane that starts at `start` and leads to the left. */
function passBy(world, start, { kind = 'pelican', level = 1, along = 0 } = {}) {
  const lane = { start, course: vec3(-1, 0, 0), stopAfter: 9000, leaveAfter: 9000 }
  return sendTrader(world, { kind, level, lane, along, dock: null, rest: 0, cargo: 'ice', callsign: 3 })
}

test('pirates are after everybody, the Flock only after pirates and robbers', () => {
  const pilot = { team: 'player', wanted: 0 }
  const robber = { team: 'player', wanted: 20 }
  const pirate = { team: 'pirate', wanted: 0 }
  const trader = { team: 'flock', wanted: 0 }
  for (const [a, b, expected] of [
    [pirate, pilot, true],
    [pirate, trader, true],
    [pilot, trader, false],
    [robber, trader, true],
    [pilot, robber, false],
    [trader, trader, false],
  ]) {
    assert.equal(areHostile(a, b), expected)
    assert.equal(areHostile(b, a), expected)
  }
  assert.ok(canHurt({ team: 'player' }, trader), 'a pilot can hit anybody')
  assert.ok(!canHurt({ team: 'flock' }, pilot), 'a patrol never hits an innocent pilot')
  assert.ok(canHurt({ team: 'flock' }, robber))
})

test('a patrol shoots past a pilot who is in the way', () => {
  const { world, ship, id } = emptyWorld()
  addDummy(world, vec3(0, 0, -620))
  addSquad(world, { team: 'flock', crew: ['kestrel'], post: vec3(0, 0, 0), position: vec3(0, 0, 300), heading: vec3(0, 0, -1) }, [])
  const events = fly(world, id, {}, 6)
  assert.ok(of(events, 'gunFired').some(({ shipId }) => shipId !== id), 'the patrol has to fire')
  assert.equal(of(events, 'shipHit').filter(({ shipId }) => shipId === id).length, 0)
  assert.equal(ship.shield, specOf(ship).shield)
})

test('a stray shot is forgiven, a robbery is not', () => {
  const { world, ship, id } = emptyWorld()
  passBy(world, vec3(60, 0, -300), { level: 9 })
  const aim = () => {
    ship.position = vec3()
    world.ships.find(({ kind }) => kind === 'pelican').position = vec3(0, 0, -300)
  }
  const stray = fly(world, id, { fire: true }, 0.7, aim)
  assert.ok(of(stray, 'flockHit').length > 0)
  assert.equal(ship.wanted, 0)

  const robbery = fly(world, id, { fire: true }, 5, aim)
  assert.equal(of(robbery, 'flockAngered').length, 1)
  assert.ok(ship.wanted > LAW.wantedSeconds - 5)

  ship.alive = false
  fly(world, id, {}, 4)
  assert.ok(ship.alive)
  assert.equal(ship.wanted, 0, 'a new ship is a new start')
})

test('robbers are hunted for a while and then forgotten', () => {
  const { world, ship, id } = emptyWorld()
  ship.wanted = 12
  addSquad(world, { team: 'flock', crew: ['kestrel'], post: vec3(0, 0, -900), visiting: true }, [])
  const hunt = fly(world, id, {}, 8)
  assert.ok(of(hunt, 'shipHit').some(({ shipId }) => shipId === id))
  const peace = fly(world, id, {}, 40)
  assert.equal(of(peace, 'flockAppeased').length, 1)
  assert.equal(world.ships.length, 1, 'visitors leave when there is nobody left to fight')
})

test('reinforcements are a match for the pilot they are after', () => {
  const { world, ship, id } = enter('harbor', { seed: 4, xp: 20000 })
  const patrol = () => world.ships.filter(({ kind }) => kind === 'kestrel')
  const usual = new Set(patrol().map((kestrel) => kestrel.id))
  assert.equal(usual.size, TRAFFIC.wing)
  assert.ok(patrol().every(({ level }) => level < ship.level), 'on a quiet day nobody needs the best pilots')

  ship.wanted = 60
  fly(world, id, { boost: true }, TRAFFIC.huntAfter + 1)
  const others = patrol().filter((kestrel) => !usual.has(kestrel.id))
  assert.equal(others.length, TRAFFIC.hunters - TRAFFIC.wing)
  assert.ok(others.every(({ level }) => level === ship.level))
})

test('the lanes of a station never cross and lead clear of everything', () => {
  for (const place of ['harbor', 'teahouse', 'castle']) {
    const { world } = enter(place)
    const solids = solidsOf(world)
    const lanes = DOCKS.map((_, dock) => laneAlong(findLandmark(place, 'station'), dock))
    const points = lanes.map(({ start, course, leaveAfter }) => Array.from({ length: 121 }, (_, i) => addScaled(start, course, (leaveAfter * i) / 120)))
    const { radius } = SHIPS.pelican
    points.forEach((line, i) => {
      for (const point of line) {
        for (const solid of solids) assert.ok(distance(point, solid.position) - solid.radius > radius * 2)
        for (const other of points.slice(i + 1).flat()) assert.ok(distance(point, other) > radius * 3)
      }
    })
  }
})

test('traders come, rest at a dock and leave without touching anything', () => {
  const { world, id } = enter('harbor', { seed: 4 })
  const docks = new Set()
  const events = fly(world, id, {}, 200, () => {
    const booked = Object.values(world.errands).map(({ dock }) => dock)
    assert.equal(new Set(booked).size, booked.length, 'every lane belongs to one trader')
    for (const errand of Object.values(world.errands)) if (errand.stage === 'docked') docks.add(errand.dock)
  })
  assert.equal(docks.size, DOCKS.length)
  assert.equal(of(events, 'collision').length, 0)
  assert.ok(of(events, 'warped').filter(({ way }) => way === 'in').length >= 5)
  assert.ok(of(events, 'warped').filter(({ way }) => way === 'out').length >= 5)
  assert.equal(of(events, 'enemiesAlerted').length, 0, 'newcomers are left in peace')
})

test('pirates raid a station and the patrol fights them', () => {
  const { world, id } = enter('teahouse', { seed: 2, chapter: TRAFFIC.peaceUntil })
  const events = fly(world, id, {}, 210)
  assert.ok(of(events, 'patrolAlerted').length > 0)
  assert.ok(of(events, 'shipDestroyed').some(({ team }) => team === 'pirate'))
})

test('a station pays more than ore is usually worth, most of all for what it is short of', () => {
  // The third chapter asks for ice, so the ice has to stay on board.
  const { world, ship, id } = emptyWorld({ cargo: { iron: 8, ice: 5, glass: 2, crystal: 0, core: 1, spark: 0 }, chapter: 2 })
  const station = findLandmark('harbor', 'station')
  const pilot = world.pilots[id]
  ship.position = addScaled(station.position, vec3(1, 0, 0), TRADE.stationRange + 60)
  assert.equal(buyerFor(world, ship), null)
  assert.equal(of(fly(world, id, { trade: true }, STEP_SECONDS), 'cargoSold').length, 0)

  ship.position = addScaled(station.position, vec3(0, 0, 1), TRADE.stationRange - 60)
  const { prices, shortage } = marketAt(world, 'harbor')
  assert.equal(prices[shortage], Math.round(PLACES.harbor.market[shortage] * TRADE.shortageRate))
  for (const ore of Object.keys(ORE_PRICES)) assert.ok(prices[ore] > ORE_PRICES[ore])

  const [sold] = of(fly(world, id, { trade: true }, STEP_SECONDS), 'cargoSold')
  assert.deepEqual(sold.sales, [{ item: 'iron', amount: 8 }, { item: 'glass', amount: 2 }])
  assert.equal(sold.money, prices.iron * 8 + prices.glass * 2)
  assert.equal(pilot.money, sold.money)
  assert.deepEqual(pilot.cargo, { iron: 0, ice: 5, glass: 0, crystal: 0, core: 1, spark: 0 })

  pilot.cargo.iron = 5
  ship.wanted = 10
  assert.equal(of(fly(world, id, { trade: true }, STEP_SECONDS), 'cargoSold').length, 0, 'nobody trades with a robber')
})

test('stations run short of something else after a while, and never of the same', () => {
  const { world } = enter('harbor')
  const seen = new Set()
  for (let i = 0; i < 4; i++) {
    const { shortage } = marketAt(world, 'harbor')
    seen.add(shortage)
    assert.notEqual(shortage, marketAt(world, 'teahouse').shortage)
    world.time += TRADE.shortageSeconds
  }
  assert.equal(seen.size, 4)
})

test('a trader on its way buys cargo as well', () => {
  const { world, ship, id } = emptyWorld({ cargo: { iron: 0, ice: 0, glass: 0, crystal: 4, core: 0, spark: 0 } })
  const trader = passBy(world, vec3(150, 0, 0))
  const [sold] = of(fly(world, id, { trade: true }, STEP_SECONDS), 'cargoSold')
  assert.equal(sold.buyerId, trader.id)
  assert.ok(sold.money > ORE_PRICES.crystal * 4)
  assert.ok(distance(sold.to, trader.position) < 5)
  assert.ok(distance(sold.position, ship.position) < 5)
})

test('whoever drives pirates away from a trader is rewarded', () => {
  const { world, ship, id } = emptyWorld({ xp: 40000 })
  const trader = passBy(world, vec3(300, 0, -700), { level: 3 })
  addSquad(world, { crew: ['vulture'], post: vec3(-200, 0, -900), level: 1 }, [])
  const raider = world.ships.find(({ team }) => team === 'pirate')
  assert.equal(of(fly(world, id, {}, 2), 'maydayCalled').length, 1)

  const before = world.pilots[id].money
  world.projectiles.push({
    id: world.nextId++, kind: 'bolt', gun: null, team: 'player', ownerId: id, position: addScaled(raider.position, vec3(0, 1, 0), 20), lastPosition: raider.position,
    velocity: addScaled(raider.velocity, vec3(0, 1, 0), -900), life: 1, damage: 900, blast: 0, piercing: 0, homing: 0, discharge: null, dischargeIn: 0, targetId: null,
  })
  const [saved] = of(fly(world, id, {}, MAYDAY.quietSeconds + 1), 'traderSaved')
  assert.equal(saved.shipId, id)
  assert.equal(saved.traderId, trader.id)
  assert.equal(saved.pay, MAYDAY.pay[0] + MAYDAY.pay[1] * 3)
  assert.ok(world.pilots[id].money >= before + saved.pay)
  assert.ok(ship.alive)
})

test('a lost trader leaves its cargo behind', () => {
  const { world, id } = emptyWorld()
  const trader = passBy(world, vec3(4000, 0, 0))
  trader.shield = 0
  trader.hull = 1
  addSquad(world, { crew: ['vulture'], post: vec3(4300, 0, 0), heading: vec3(-1, 0, 0) }, [])
  const events = fly(world, id, {}, 12)
  assert.equal(of(events, 'traderLost').length, 1)
  assert.equal(of(events, 'traderSaved').length, 0)
  assert.ok(world.drops.filter(({ item }) => item === 'ice').length > 5)
  assert.deepEqual(world.errands, {})
})

test('only pirates count for a hunt', () => {
  const contract = { id: 'patrol', goal: { type: 'hunt', place: 'harbor', amount: 5 }, xp: 1, pay: 1 }
  const { world, id } = emptyWorld({ chapter: 99, contract })
  const strike = (ship) => {
    ship.hull = 1
    ship.shield = 0
    world.projectiles.push({
      id: world.nextId++, kind: 'bolt', gun: null, team: 'player', ownerId: id, position: ship.position, lastPosition: ship.position,
      velocity: ship.velocity, life: 1, damage: 50, blast: 0, piercing: 0, homing: 0, discharge: null, dischargeIn: 0, targetId: null,
    })
    fly(world, id, {}, STEP_SECONDS * 2)
    assert.ok(!ship.alive)
  }
  addSquad(world, { team: 'flock', crew: ['kestrel'], post: vec3(3000, 0, 0) }, [])
  strike(world.ships.at(-1))
  assert.equal(world.pilots[id].tally, 0)
  addSquad(world, { crew: ['vulture'], post: vec3(3000, 0, 0) }, [])
  strike(world.ships.at(-1))
  assert.equal(world.pilots[id].tally, 1)
})

test('a trader crosses a field of rocks without a scratch, close enough to be seen', () => {
  for (const place of ['quarry', 'rings', 'sandbox']) {
    const { world, ship, id } = enter(place, { seed: 6 })
    clearTheSky(world)
    const lane = laneBy(world, ship.position)
    assert.ok(lane, `no way through ${place}`)
    const trader = sendTrader(world, { kind: 'magpie', level: 1, lane, dock: null, rest: 0, cargo: 'iron', callsign: 0 })
    let closest = Infinity
    const events = fly(world, id, {}, 60, () => {
      closest = Math.min(closest, distance(trader.position, ship.position))
    })
    assert.equal(of(events, 'collision').length, 0)
    assert.ok(closest < 1400, `passed ${closest} m away from ${place}`)
    assert.ok(!world.ships.includes(trader), 'it must have left by now')
    const flown = dot(sub(trader.position, lane.start), lane.course)
    assert.ok(flown > LANE.passage)
  }
})

test('an escort keeps beside its ward', () => {
  const { world, id } = emptyWorld()
  const trader = passBy(world, vec3(0, 0, -800))
  addSquad(world, { team: 'flock', crew: ['kestrel', 'kestrel'], post: trader.position, position: vec3(200, 0, -800), heading: vec3(-1, 0, 0), visiting: true, wardId: trader.id }, [])
  fly(world, id, {}, 25)
  const escort = world.ships.filter(({ kind }) => kind === 'kestrel')
  assert.equal(escort.length, 2)
  for (const kestrel of escort) {
    assert.ok(distance(kestrel.position, trader.position) < 160, `${distance(kestrel.position, trader.position)} m away`)
    assert.ok(dot(noseOf(kestrel), noseOf(trader)) > 0.97)
  }
})

test('a freighter can be hit from bow to stern and is hard to push', () => {
  const { world, ship, id } = emptyWorld()
  const freighter = addShip(world, { kind: 'pelican', team: 'flock', level: 1, position: vec3(30, 0, -300), heading: vec3(-1, 0, 0) })
  const hold = () => Object.assign(freighter, { position: vec3(30, 0, -300), velocity: vec3() })
  const events = fly(world, id, { fire: true }, 0.4, hold)
  assert.ok(of(events, 'shipHit').some(({ shipId }) => shipId === freighter.id), 'the bow has to be in the way')

  Object.assign(freighter, { position: vec3(30, 0, -300), velocity: vec3() })
  Object.assign(ship, { position: vec3(0, 0, -200), velocity: vec3(0, 0, -200) })
  const crash = fly(world, id, { throttle: 1 }, 0.7)
  assert.ok(of(crash, 'collision').some(({ shipId }) => shipId === id))
  assert.ok(lengthOf(sub(freighter.position, vec3(30, 0, -300))) < 60)
  assert.ok(ship.position.z > freighter.position.z, 'nobody flies through a freighter')
})

test('the freighter never moves to where a pilot already is, because it could not be found there', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { world } = enter('rings', { seed })
    world.wanderer = { place: 'belt', timer: 0 }
    stepWorld(world, new Map())
    assert.notEqual(world.wanderer.place, 'rings')
    assert.notEqual(world.wanderer.place, 'belt')
  }
})
