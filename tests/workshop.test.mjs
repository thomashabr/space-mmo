import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { openSaveFile } from '../src/save.ts'
import { MAX_LEVEL, ORE_PRICES, SHIPS } from '../src/sim/config.ts'
import { idleInput } from '../src/sim/flight.ts'
import { vec3 } from '../src/sim/math.ts'
import { COATS, ENGINES, GUNS, offerOf, PART_IDS, slotOf, unlockedAt } from '../src/sim/parts.ts'
import { createPilot } from '../src/sim/pilot.ts'
import { STORY } from '../src/sim/quests.ts'
import { addShip, refit, specOf } from '../src/sim/ships.ts'
import { acquire, award, offersFor, owns, salesOf, sellCargo, standingOf, valueOf } from '../src/sim/shop.ts'
import { addPlayer, createWorld, STEP_SECONDS, stepWorld } from '../src/sim/world.ts'

const RICH = { xp: 1e6, money: 2_000_000 }

/** Browsers remember the pilot, Node has nothing to remember with. */
const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
}
beforeEach(() => storage.clear())
const saveFile = openSaveFile('')

/** A ship with the given parts at the origin of the harbor and a row of targets in front of it. */
function shootingRange(parts, targets) {
  const pilot = { ...createPilot(), ...RICH }
  for (const part of parts) award(pilot, part)
  const world = createWorld(1)
  const id = addPlayer(world, pilot)
  const ship = world.ships.find((other) => other.id === id)
  ship.position = vec3()
  ship.velocity = vec3()
  const dummies = targets.map((position) => addShip(world, { kind: 'condor', team: 'pirate', level: 1, position, heading: vec3(1, 0, 0) }))
  for (const dummy of dummies) dummy.velocity = vec3()
  const shoot = (seconds) => {
    const events = []
    for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i++) {
      events.push(...stepWorld(world, new Map([[id, { ...idleInput(), fire: true, aimAssist: 1 }]])))
    }
    return events
  }
  return { world, ship, dummies, shoot }
}

test('buying takes the money, mounts the part and happens only once', () => {
  const pilot = { ...createPilot(), ...RICH }
  acquire(pilot, 'thunder')
  assert.equal(pilot.money, RICH.money - GUNS.thunder.price)
  assert.equal(pilot.fit.gun, 'thunder')
  acquire(pilot, 'hail')
  assert.equal(pilot.fit.gun, 'hail', 'the factory gun is always there')
  assert.equal(standingOf(pilot, 'thunder'), 'owned')
  acquire(pilot, 'thunder')
  assert.equal(pilot.money, RICH.money - GUNS.thunder.price, 'nobody pays twice')
})

test('nobody gets a part without the money or the level for it', () => {
  const poor = { ...createPilot(), xp: RICH.xp, money: ENGINES.whirlwind.price - 1 }
  assert.equal(standingOf(poor, 'whirlwind'), 'expensive')
  const green = { ...createPilot(), money: RICH.money }
  assert.equal(standingOf(green, 'whirlwind'), 'locked')
  for (const pilot of [poor, green]) {
    const before = structuredClone(pilot)
    acquire(pilot, 'whirlwind')
    assert.deepEqual(pilot, before)
  }
})

test('parts change what the ship can do, paint does not', () => {
  const factory = { kind: 'ironclad', level: 3, fit: createPilot().fit }
  const withPart = (part) => specOf({ ...factory, fit: { ...factory.fit, [slotOf(part)]: part } })
  assert.deepEqual(specOf(factory), specOf({ kind: 'ironclad', level: 3 }))
  assert.ok(withPart('mistral').boostSpeed > SHIPS.ironclad.boostSpeed * 1.4)
  assert.ok(withPart('whirlwind').yawRate > SHIPS.ironclad.yawRate * 1.3)
  assert.ok(withPart('monsoon').energy > SHIPS.ironclad.energy * 1.5)
  assert.ok(withPart('thunder').gun.damage > GUNS.thunder.gun.damage, 'higher levels hit harder with every gun')
  for (const coat of Object.keys(COATS)) assert.deepEqual(withPart(coat), specOf(factory))
})

test('a refitted ship leaves the hangar in the best shape its parts allow', () => {
  const { ship } = shootingRange([], [])
  Object.assign(ship, { shield: 1, hull: 1, energy: 1 })
  refit(ship, { ...ship.fit, engine: 'monsoon' })
  const { shield, hull, energy } = specOf(ship)
  assert.deepEqual([ship.shield, ship.hull, ship.energy], [shield, hull, energy])
  assert.ok(energy > SHIPS.ironclad.energy)
})

test('the dispatcher recommends only guns and engines the pilot can really buy', () => {
  const pilot = { ...createPilot(), xp: RICH.xp, money: ENGINES.whirlwind.price }
  assert.deepEqual(offersFor(pilot), ['whirlwind', 'cloudburst'], 'the most valuable first')
  acquire(pilot, 'whirlwind')
  assert.deepEqual(offersFor(pilot), [])
  assert.deepEqual(offersFor({ ...createPilot(), money: RICH.money }), [], 'a beginner has no level for anything')
})

test('every part gets unlocked at one level, the factory ones never', () => {
  const levels = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1)
  const unlocked = levels.flatMap(unlockedAt)
  assert.deepEqual(unlocked.toSorted(), PART_IDS.filter((part) => offerOf(part).price > 0).toSorted())
})

test('every gun hurts what it is aimed at, and each in its own way', () => {
  for (const gun of Object.keys(GUNS)) {
    const { dummies, shoot } = shootingRange([gun], [vec3(0, 0, -260)])
    const events = shoot(1.2)
    assert.ok(events.some((event) => event.type === 'shipHit' && event.shipId === dummies[0].id), gun)
    assert.ok(events.every((event) => event.type !== 'gunFired' || event.gun === gun))
  }

  const cloudburst = shootingRange(['cloudburst'], [vec3(0, 0, -200)])
  cloudburst.shoot(STEP_SECONDS)
  assert.equal(cloudburst.world.projectiles.length, GUNS.cloudburst.gun.bolts)

  const thunder = shootingRange(['thunder'], [vec3(0, 0, -300), vec3(30, 0, -280)])
  thunder.shoot(1)
  assert.ok(thunder.dummies[1].shield < SHIPS.condor.shield, 'a shell hurts the neighbour too')

  const lightning = shootingRange(['lightning'], [vec3(0, 0, -300)])
  lightning.shoot(0.5)
  assert.ok(lightning.dummies[0].shield > 0 && lightning.dummies[0].hull < SHIPS.condor.hull, 'part of a lightning goes through the shield')
})

test('a new ship after a crash has the same parts', () => {
  const { ship, shoot } = shootingRange(['lightning', 'whirlwind'], [])
  const { fit } = ship
  ship.alive = false
  shoot(4)
  assert.ok(ship.alive)
  assert.deepEqual(ship.fit, fit)
})

test('the market takes everything except what the quest needs', () => {
  const pilot = createPilot()
  pilot.chapter = STORY.findIndex(({ id }) => id === 'iron')
  Object.assign(pilot.cargo, { iron: 15, ice: 4, core: 1 })
  assert.deepEqual(salesOf(pilot), [{ item: 'iron', amount: 3 }, { item: 'ice', amount: 4 }])
  const value = valueOf(salesOf(pilot))
  assert.equal(value, 3 * ORE_PRICES.iron + 4 * ORE_PRICES.ice)
  sellCargo(pilot)
  assert.equal(pilot.money, value)
  assert.deepEqual([pilot.cargo.iron, pilot.cargo.ice, pilot.cargo.core], [12, 0, 1])
  assert.deepEqual(salesOf(pilot), [])
})

test('money and parts survive a reload', () => {
  const pilot = { ...createPilot(), ...RICH }
  for (const part of ['thunder', 'monsoon', 'mara', 'blueonion']) acquire(pilot, part)
  saveFile.save(pilot)
  const loaded = saveFile.load()
  assert.deepEqual({ ...loaded, parts: loaded.parts.toSorted() }, { ...pilot, parts: pilot.parts.toSorted() })
})

test('salvage and ranks survive a reload, but only for parts the pilot owns', () => {
  const pilot = { ...createPilot(), stock: { scrap: 12, coil: 3, seed: 1 }, ranks: { hail: 3, tradewind: 2 } }
  saveFile.save(pilot)
  assert.deepEqual(saveFile.load().stock, pilot.stock)
  assert.deepEqual(saveFile.load().ranks, pilot.ranks)
  saveFile.save({ ...pilot, stock: { scrap: -5, coil: 'many' }, ranks: { hail: 99, thunder: 4, vela: 3, nonsense: 2 } })
  assert.deepEqual(saveFile.load().stock, { scrap: 0, coil: 0, seed: 0 })
  assert.deepEqual(saveFile.load().ranks, { hail: 5 })
})

test('a record from the time before money still loads and gets its back pay', () => {
  const { xp, cargo, tally } = createPilot()
  saveFile.save({ xp, cargo, tally, chapter: 3, contract: null })
  const pilot = saveFile.load()
  assert.equal(pilot.money, STORY[0].pay + STORY[1].pay + STORY[2].pay)
  assert.deepEqual(pilot.fit, createPilot().fit)
})

test('a record from the time when the parts had Czech names keeps all of them', () => {
  saveFile.save({ ...createPilot(), ...RICH, parts: ['hrom', 'monzun', 'zlato', 'mara'], fit: { gun: 'hrom', engine: 'monzun', coat: 'zlato' } })
  const pilot = saveFile.load()
  assert.deepEqual(pilot.parts.toSorted(), ['gold', 'mara', 'monsoon', 'thunder'])
  assert.deepEqual(pilot.fit, { hull: 'ironclad', gun: 'thunder', engine: 'monsoon', coat: 'gold' }, 'a ship from those days turns into the one everybody starts with')
})

test('a tampered record cannot mount what was never bought', () => {
  saveFile.save({ ...createPilot(), ...RICH, parts: ['thunder', 'nonsense'], fit: { gun: 'lightning', engine: 'thunder', coat: 7 } })
  const pilot = saveFile.load()
  assert.deepEqual(pilot.parts, ['thunder'])
  assert.deepEqual(pilot.fit, { ...createPilot().fit, gun: 'thunder' })
  assert.equal(pilot.money, RICH.money)
})

test('the tycoon can afford every part for sale and leaves the record of the player alone', () => {
  saveFile.save({ ...createPilot(), money: 70 })
  const tycoonFile = openSaveFile('?quality=low&rich')
  const tycoon = tycoonFile.load()
  for (const part of PART_IDS) acquire(tycoon, part)
  for (const part of PART_IDS) assert.equal(owns(tycoon, part), !offerOf(part).trophy, part)
  tycoonFile.save(tycoon)
  assert.equal(saveFile.load().money, 70)
  assert.deepEqual(tycoonFile.load().parts.length, tycoon.parts.length)
})

test('a trophy cannot be bought, only won, and stays once it is there', () => {
  const pilot = { ...createPilot(), ...RICH }
  const before = structuredClone(pilot)
  acquire(pilot, 'solarwind')
  assert.deepEqual(pilot, before, 'no money in the galaxy is enough')
  assert.equal(standingOf(pilot, 'solarwind'), 'trophy')
  award(pilot, 'solarwind')
  assert.equal(standingOf(pilot, 'solarwind'), 'mounted')
  acquire(pilot, 'tradewind')
  acquire(pilot, 'solarwind')
  assert.equal(pilot.fit.engine, 'solarwind')
  assert.equal(pilot.money, RICH.money)
  saveFile.save(pilot)
  assert.equal(saveFile.load().fit.engine, 'solarwind')
})

test('better parts cost more and never need a lower level', () => {
  for (const slot of ['gun', 'engine', 'coat']) {
    const offers = PART_IDS.filter((part) => slotOf(part) === slot).map(offerOf).filter((offer) => !offer.trophy)
    assert.equal(offers[0].price, 0, 'the first one comes with the ship')
    offers.slice(1).forEach(({ price, level }, i) => assert.ok(price > offers[i].price && level >= offers[i].level))
  }
})
