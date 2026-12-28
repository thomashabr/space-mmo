import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PLACES } from '../src/sim/atlas.ts'
import { DASH, NOVA, RAID, RINGS } from '../src/sim/config.ts'
import { behind } from '../src/sim/firebird.ts'
import { add, addScaled, cross, normalize, scale, sub, UP, vec3 } from '../src/sim/math.ts'
import { isSealed, partsOf } from '../src/sim/mounts.ts'
import { FACTORY_FIT } from '../src/sim/parts.ts'
import { chaptersBefore } from '../src/sim/quests.ts'
import { refugeFor, warningFor } from '../src/sim/raid-warnings.ts'
import { heartOf } from '../src/sim/raid.ts'
import { specOf } from '../src/sim/ships.ts'
import { TROPHIES } from '../src/sim/spoils.ts'
import { stepWorld } from '../src/sim/world.ts'
import { createAutopilot } from './autopilot.mjs'
import { enter, fly, steps } from './helpers.mjs'

/** Holds a ship in one spot in front of the boss, no matter what happens to it. */
function visit(stage, distance = 900, pilot = {}) {
  const { world, id, ship } = enter('graveyard', { chapter: chaptersBefore('firebird'), xp: 5000, ...pilot })
  const { raid } = world
  const spot = addScaled(raid.position, PLACES.graveyard.lair.heading, distance)
  const stay = () => Object.assign(ship, { position: spot, lastPosition: spot, velocity: vec3() })
  const wait = (seconds, onStep) => {
    const events = []
    for (let i = 0; i < steps(seconds); i++) {
      stay()
      onStep?.()
      events.push(...stepWorld(world, new Map()))
    }
    return events
  }
  const reached = new Set()
  const beat = () => {
    // Whatever is open gets destroyed until the wanted stage begins.
    for (const part of partsOf(world, raid.id)) if (!isSealed(world, part)) part.alive = false
    for (const other of world.ships) if (other.kind === 'phoenix') other.alive = false
  }
  for (let i = 0; i < 60 && raid.stage !== stage; i++) for (const event of wait(0.5, () => raid.stage !== stage && beat())) if (event.type === 'raidStage') reached.add(event.stage)
  assert.equal(raid.stage, stage)
  return { world, id, ship, raid, wait, reached }
}

test('the bird sleeps until somebody comes close', () => {
  const { world, id } = enter('graveyard')
  fly(world, id, {}, 3)
  assert.equal(world.raid.stage, 'asleep')
  assert.equal(partsOf(world, world.raid.id).length, 0)
  const { reached } = visit('feathers')
  assert.deepEqual([...reached], ['waking', 'feathers'])
})

test('only the part whose time has come can be hurt', () => {
  const early = visit('feathers')
  const [feather, furnace] = ['feather', 'furnace'].map((kind) => partsOf(early.world, early.raid.id).find((part) => part.kind === kind))
  assert.ok(!isSealed(early.world, feather))
  assert.ok(isSealed(early.world, furnace))

  const late = visit('heart')
  assert.deepEqual(partsOf(late.world, late.raid.id).filter((part) => part.alive).map(({ kind }) => kind), ['furnace'])
  assert.ok(partsOf(late.world, late.raid.id).every((part) => !isSealed(late.world, part)))
})

/** Waits for the flash either in the open or behind a piece of the gate. */
function faceTheFlash(hides) {
  const { world, ship, raid, wait } = visit('heart')
  raid.attack = { type: 'nova', age: 0 }
  const [shelter] = raid.shelters
  const spot = hides ? behind(shelter, heartOf(raid)) : addScaled(heartOf(raid), vec3(0, 0, 1), 700)
  const events = wait(NOVA.chargeSeconds + 0.1, () => {
    // Rings and eyes are not what this is about.
    raid.rings = []
    world.projectiles = []
    Object.assign(ship, { position: spot, lastPosition: spot, ...pick(specOf(ship)) })
  })
  return { burned: events.some((event) => event.type === 'shipHit' && event.shipId === ship.id), shelter }
}
const pick = ({ shield, hull }) => ({ shield, hull })

test('a piece of the gate saves from the flash and melts', () => {
  const open = faceTheFlash(false)
  assert.ok(open.burned)
  assert.ok(open.shelter.standing)
  const hidden = faceTheFlash(true)
  assert.ok(!hidden.burned)
  assert.ok(!hidden.shelter.standing)
})

/** Lets a ring pass a ship that sits this many radii beside its middle. */
function meetRing(aside) {
  const { world, ship, raid, wait } = visit('feathers', 1200)
  const course = normalize(sub(ship.position, raid.position))
  const across = normalize(cross(course, UP))
  const start = add(addScaled(ship.position, course, -300), scale(across, -aside * RINGS.radius))
  ship.shield = 20
  raid.pause = 60
  raid.rings = [
    { id: 1, position: start, lastPosition: start, velocity: scale(course, RINGS.speed), radius: RINGS.radius, age: 2, targetId: ship.id, offset: across, released: true, spent: false },
  ]
  const events = wait(2, () => {
    world.projectiles = []
  })
  return { passed: events.some((event) => event.type === 'ringPassed'), hurt: events.some((event) => event.type === 'shipHit' && event.shipId === ship.id), shield: ship.shield }
}

test('the middle of a ring charges the shield, the rim burns and outside nothing happens', () => {
  const middle = meetRing(0)
  assert.ok(middle.passed && !middle.hurt)
  assert.ok(middle.shield > 45)
  const rim = meetRing(1)
  assert.ok(rim.hurt && !rim.passed)
  const outside = meetRing(1.6)
  assert.ok(!outside.hurt && !outside.passed)
})

test('the pilot is told what to do about every attack, and only when it concerns him', () => {
  const { world, ship, raid } = visit('heart')
  const facing = PLACES.graveyard.lair.heading
  const stand = (position) => Object.assign(ship, { position, lastPosition: position })
  const perilOf = () => warningFor(world, ship)?.peril ?? null
  const inFront = addScaled(heartOf(raid), facing, 700)
  raid.rings = []

  raid.attack = { type: 'nova', age: NOVA.chargeSeconds / 2 }
  stand(inFront)
  assert.deepEqual(warningFor(world, ship), { peril: 'nova', left: 0.5 })
  // Whoever goes where he is sent is safe.
  stand(refugeFor(world, ship))
  assert.equal(perilOf(), 'shaded')
  assert.equal(refugeFor(world, ship), null)

  raid.attack = { type: 'cage', age: 1, course: facing }
  stand(inFront)
  assert.equal(perilOf(), 'cage')
  stand(addScaled(inFront, UP, 900))
  assert.equal(perilOf(), null)

  raid.attack = { type: 'dash', age: DASH.aimSeconds / 2, course: facing, hasHit: false, stunnedAt: null }
  assert.equal(perilOf(), 'dash')
  Object.assign(raid.attack, { age: 2, stunnedAt: 2 })
  assert.deepEqual(warningFor(world, ship), { peril: 'stunned', left: 1 })
})

test('after a death only the current stage starts again', () => {
  const { world, id, ship, raid } = visit('heart')
  const furnace = partsOf(world, raid.id).find((part) => part.kind === 'furnace')
  furnace.hull = 10
  ship.alive = false
  const events = fly(world, id, {}, 4)
  assert.ok(events.some((event) => event.type === 'raidRetried' && event.stage === 'heart'))
  assert.equal(raid.stage, 'heart')
  assert.equal(furnace.hull, specOf(furnace).hull)
})

test('every victory brings another part that nobody sells, and money once there is none left', () => {
  const parts = []
  for (const expected of [1, 2, 3, 3]) {
    const { world, id, wait } = visit('won', 900, { parts: [...parts], seed: expected })
    const { money } = world.pilots[id]
    const events = wait(20)
    const spoils = events.find((event) => event.type === 'spoilsTaken')
    assert.ok(spoils, 'the egg never arrived')
    if (spoils.part) {
      assert.ok(TROPHIES.includes(spoils.part) && !parts.includes(spoils.part))
      assert.ok(Object.values(world.pilots[id].fit).includes(spoils.part), 'it is mounted at once')
      parts.push(spoils.part)
    } else assert.ok(world.pilots[id].money > money)
    assert.equal(parts.length, expected)
  }
  assert.deepEqual(parts.toSorted(), TROPHIES.toSorted())
})

test('one patient pilot can beat the whole raid', () => {
  const { world, id } = enter('graveyard', { seed: 5, chapter: chaptersBefore('firebird'), xp: 7000, fit: { ...FACTORY_FIT, gun: 'lightning', engine: 'whirlwind' } })
  const autopilot = createAutopilot()
  const stages = []
  let won = false
  for (let i = 0; i < steps(12 * 60) && !won; i++) {
    for (const event of stepWorld(world, new Map([[id, autopilot(world, id)]]))) {
      if (event.type === 'raidStage') stages.push(event.stage)
      if (event.type === 'questFinished') won = event.quest.id === 'firebird'
    }
  }
  assert.ok(won, `stuck after ${stages.at(-1)}`)
  assert.deepEqual(stages, ['waking', 'feathers', 'opening', 'heart', 'falling', 'ashes', 'phoenix', 'won'])
  assert.ok(world.time > RAID.wakingSeconds + 120, 'a boss should not fall over')
})
