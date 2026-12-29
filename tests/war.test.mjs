import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openSaveFile } from '../src/save.ts'
import { PLACES } from '../src/sim/atlas.ts'
import { openBattle } from '../src/sim/battle.ts'
import { damageShip } from '../src/sim/combat.ts'
import { FLEETS, WAR } from '../src/sim/config.ts'
import { isCover, isHeart, isSealed } from '../src/sim/mounts.ts'
import { createPilot } from '../src/sim/pilot.ts'
import { areHostile } from '../src/sim/sides.ts'
import { battleAt, CAPITALS, enemyOf, FACTIONS, frontAt, FRONTS, isDeserted, ownerOf, untilBattle } from '../src/sim/war.ts'
import { STEP_SECONDS } from '../src/sim/world.ts'
import { arrive, enter, fly } from './helpers.mjs'

const HOUR = 3600
const NOON = 12 * HOUR

const partsOf = (world, faction) => world.ships.filter((ship) => ship.mount && ship.faction === faction)
const flying = (world) => world.ships.filter((ship) => !ship.mount && ship.team !== 'player')

/** Hits something as hard as it takes, as if the pilot had done it. */
function destroy(world, id, ship) {
  ship.shield = 0
  ship.hull = 1
  world.projectiles.push({
    id: world.nextId++, kind: 'bolt', gun: null, team: 'player', faction: world.pilots[id].faction, ownerId: id, position: ship.position, lastPosition: ship.position,
    velocity: { x: 0, y: 0, z: 1 }, life: 1, damage: 10, blast: 0, piercing: 0, homing: 0, discharge: null, dischargeIn: 0, targetId: null,
  })
}

test('every hour the fleets meet somewhere else, and the whole map agrees where', () => {
  for (let hour = 0; hour < 7; hour++) {
    const now = NOON + hour * HOUR + 600
    const front = frontAt(now)
    assert.equal(front.left, HOUR - 600)
    assert.equal(untilBattle(front.system, now), 0)
    for (const { system, battlefield } of FRONTS) {
      assert.equal(isDeserted(battlefield, now), system !== front.system)
      const wait = untilBattle(system, now)
      if (wait > 0) assert.equal(frontAt(now + wait + 1).system, system, `${system} is not where the fleets meet next`)
    }
    assert.notEqual(frontAt(now + HOUR).system, front.system)
  }
  assert.equal(untilBattle('jewelbox', NOON), null)
  assert.ok(!isDeserted('harbor', NOON))
  assert.equal(battleAt('harbor', NOON), null)
})

test('capitals never fall, everything else belongs to whoever has won there last', () => {
  for (const faction of FACTIONS) for (let hour = 0; hour < 9; hour++) assert.equal(ownerOf(CAPITALS[faction], NOON + hour * HOUR), faction)
  assert.equal(ownerOf('jewelbox', NOON), null)
  const { system, hour } = frontAt(NOON)
  const owners = new Set(Array.from({ length: 40 }, (_, i) => ownerOf(system, NOON + i * 3 * HOUR)))
  assert.equal(owners.size, 2, 'the same side wins every battle')
  for (const winner of FACTIONS) {
    const battles = { [system]: { hour, winner } }
    assert.equal(ownerOf(system, NOON, battles), winner, 'a battle counts at once for those who have fought it')
    assert.equal(ownerOf(system, NOON + 2 * HOUR, battles), winner, 'nobody may lose a system before the war is back')
    assert.equal(ownerOf(system, NOON + 3 * HOUR, battles), winner)
    assert.equal(ownerOf(system, NOON + 4 * HOUR, battles), ownerOf(system, NOON + 4 * HOUR), 'the next battle there decides anew')
  }
})

/** Who flies around when somebody arrives at the reef, the navy by its side and everybody else by their team. */
const crewsOf = (fields) => flying(arrive('reef', NOON, fields).world).map(({ team, faction }) => faction ?? team)

test('newcomers only meet pirates, until they choose a side', () => {
  assert.deepEqual([...new Set(crewsOf({}))], ['pirate'])
  assert.deepEqual([...new Set(crewsOf({ faction: 'mara' }))], ['vela'])
  // At home the pirates are still there, but so is the navy.
  assert.deepEqual([...new Set(crewsOf({ faction: 'vela' }))].toSorted(), ['pirate', 'vela'])
})

test('the navy fights its enemy and leaves its own pilots alone', () => {
  const { world, ship } = arrive('reef', NOON, { faction: 'mara' })
  for (const guard of flying(world)) assert.ok(areHostile(guard, ship))
  const home = arrive('reef', NOON, { faction: 'vela' })
  const friends = flying(home.world).filter(({ team }) => team === 'navy')
  assert.ok(friends.length > 0)
  for (const friend of friends) assert.ok(!areHostile(friend, home.ship))
})

test('a battle needs a pilot with a side, and there is only one while the war is there', () => {
  assert.equal(arrive('tinderbox', NOON).world.war, null)
  assert.equal(arrive('harbor', NOON, { faction: 'vela' }).world.war, null)
  const { world } = arrive('tinderbox', NOON, { faction: 'vela' })
  assert.equal(world.war.system, 'campfire')
  assert.deepEqual(world.giants.map(({ kind, faction }) => [kind, faction]), [['meridian', 'vela'], ['hunger', 'mara']])
  for (const faction of FACTIONS) {
    const kinds = flying(world).filter((ship) => ship.faction === faction).map(({ kind }) => kind)
    assert.equal(kinds.filter((kind) => kind === FLEETS[faction].heavy).length, WAR.fleets[faction].heavies)
    assert.equal(kinds.filter((kind) => kind === FLEETS[faction].frigate).length, WAR.fleets[faction].frigates + (faction === 'mara' ? WAR.outnumbered : 0))
  }
})

test('nothing hurts a flagship until its fleet has lost, and then only the one of the enemy', () => {
  for (const side of FACTIONS) {
    const { world, id } = arrive('tinderbox', NOON, { faction: side })
    const enemy = enemyOf(side)
    for (const part of [...partsOf(world, side), ...partsOf(world, enemy)]) assert.ok(isSealed(world, part))
    world.war.scores[side] = WAR.goal
    const events = fly(world, id, {}, 0.1)
    assert.ok(events.some((event) => event.type === 'warStage' && event.stage === 'breach'))
    for (const part of partsOf(world, side)) assert.ok(isSealed(world, part))
    assert.ok(isSealed(world, partsOf(world, enemy).find(isHeart)), 'the reactor is still covered')
    const covers = partsOf(world, enemy).filter(isCover)
    for (const cover of covers) {
      assert.ok(!isSealed(world, cover))
      damageShip(cover, 1e5, cover.position, id, [])
    }
    assert.ok(!isSealed(world, partsOf(world, enemy).find(isHeart)))
  }
})

/** Lets a pilot win without fighting for it. */
function win(world, id) {
  const enemy = enemyOf(world.war.side)
  world.war.scores[world.war.side] = WAR.goal
  const events = fly(world, id, {}, 0.1)
  for (const cover of partsOf(world, enemy).filter(isCover)) destroy(world, id, cover)
  events.push(...fly(world, id, {}, 0.1))
  destroy(world, id, partsOf(world, enemy).find(isHeart))
  events.push(...fly(world, id, {}, 11))
  return events
}

test('the end of the flagship wins the system, and the first victory of the hour pays best', () => {
  const { world, id, pilot, ship } = arrive('tinderbox', NOON + 60, { faction: 'mara', xp: 30_000 })
  const before = pilot.money
  const events = win(world, id)
  assert.ok(events.some((event) => event.type === 'giantDestroyed' && event.kind === 'meridian' && event.attackerId === id))
  assert.equal(world.war.stage, 'won')
  const paid = events.find((event) => event.type === 'warPaid')
  assert.ok(paid.hasWon && paid.isFirst)
  assert.ok(pilot.money >= before + paid.money)
  assert.deepEqual(pilot.battles.campfire, { hour: battleAt('tinderbox', NOON).hour, winner: 'mara' })
  assert.equal(ownerOf('campfire', NOON + 60, pilot.battles), 'mara')
  fly(world, id, {}, 6)
  assert.ok(!flying(world).some(({ faction }) => faction === 'vela'), 'the beaten fleet is still there')

  world.ships = [ship]
  Object.assign(world, { giants: [], brains: {}, squads: [] })
  openBattle(world, [])
  const again = win(world, id).find((event) => event.type === 'warPaid')
  assert.ok(!again.isFirst)
  assert.ok(again.money < paid.money / 2, `${again.money} for the second time, ${paid.money} for the first`)
})

test('a victory stays, no matter what happens later in the same hour', () => {
  const { world, id, pilot } = arrive('tinderbox', NOON + 60, { faction: 'vela' })
  pilot.battles = { campfire: { hour: world.war.hour, winner: 'vela' } }
  world.war.scores.mara = WAR.goal
  const events = fly(world, id, {}, 6)
  assert.equal(world.war.stage, 'lost')
  assert.ok(events.some((event) => event.type === 'giantLeft' && event.kind === 'meridian'))
  assert.equal(pilot.battles.campfire.winner, 'vela')
})

test('a flagship nobody finishes off gets away, but the battle is won', () => {
  const { world, id, pilot } = arrive('offbeat', NOON + 2 * HOUR, { faction: 'vela' })
  world.war.scores.vela = WAR.goal
  fly(world, id, {}, 0.1)
  world.war.left = 0.05
  const events = fly(world, id, {}, 4)
  assert.ok(events.some((event) => event.type === 'giantLeft' && event.kind === 'hunger'))
  assert.equal(pilot.battles.metronome.winner, 'vela')
  assert.deepEqual(world.giants.map(({ kind }) => kind), ['meridian'])
})

test('leaving the battlefield ends the battle for whoever leaves', () => {
  const { world, id } = arrive('tinderbox', NOON, { faction: 'vela' })
  fly(world, id, { jumpTo: 'teahouse' }, STEP_SECONDS)
  fly(world, id, {}, 18)
  assert.equal(world.place, 'teahouse')
  assert.equal(world.war, null)
  assert.equal(world.giants.length, 0)
})

test('hunts count whoever stands guard there', () => {
  const hunt = { id: 'patrol', goal: { type: 'hunt', place: 'reef', amount: 2 }, xp: 10, pay: 10 }
  const { world, id, pilot } = arrive('reef', NOON, { faction: 'mara', chapter: 8, contract: hunt })
  const [guard] = flying(world)
  destroy(world, id, guard)
  fly(world, id, {}, 0.1)
  assert.equal(pilot.tally, 1)
})

test('the record keeps the side and the battles, and drops what makes no sense', () => {
  const store = new Map()
  globalThis.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) }
  const file = openSaveFile('')
  file.save({ ...createPilot(), faction: 'mara', battles: { duet: { hour: 7, winner: 'mara' } } })
  assert.equal(file.load().faction, 'mara')
  assert.deepEqual(file.load().battles, { duet: { hour: 7, winner: 'mara' } })
  file.save({ ...createPilot(), faction: 'flock', battles: { duet: { hour: 7, winner: 'nobody' }, atlantis: { hour: 1, winner: 'vela' } } })
  assert.equal(file.load().faction, null)
  assert.deepEqual(file.load().battles, {})
  delete globalThis.localStorage
})

test('pilots arrive on a battlefield with a free view and out of reach of the enemy', () => {
  for (const { battlefield } of FRONTS) {
    const { danger, guards, giant, landmarks, planet } = PLACES[battlefield]
    assert.ok(danger > 0 && planet)
    assert.deepEqual([guards.length, giant, landmarks.length], [0, null, 0])
    const { world, id } = enter(battlefield, { faction: 'vela' })
    const events = fly(world, id, {}, 2)
    assert.ok(!events.some((event) => event.type === 'shipHit' && event.shipId === id), `under fire right after arriving at ${battlefield}`)
  }
})
