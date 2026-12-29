import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SHIPS } from '../src/sim/config.ts'
import { speedOf } from '../src/sim/flight.ts'
import { add, addScaled, angleBetween, distance, FORWARD, normalize, scale, sub, UP, vec3 } from '../src/sim/math.ts'
import { FACTORY_FIT, HULLS } from '../src/sim/parts.ts'
import { spheresOf } from '../src/sim/ships.ts'
import { noseOf } from '../src/sim/targeting.ts'
import { addDummy, emptyWorld, fly, plantRocks } from './helpers.mjs'

const BACK = vec3(0, 0, 1)
const RIGHT = vec3(1, 0, 0)

/** From behind and above the ship, as on the screen. */
const look = (direction, leads = false) => ({ eye: add(scale(direction, -50), scale(UP, 14)), direction, leads })
/** The look that has a point right in the middle, for a ship at the origin. */
function lookAt(point) {
  let direction = normalize(point)
  for (let i = 0; i < 6; i++) direction = normalize(sub(point, look(direction).eye))
  return look(direction)
}

test('a pilot can look at a resting ship from all sides, and it comes along once there is power', () => {
  const { world, ship, id } = emptyWorld()
  fly(world, id, { sight: look(BACK) }, 2)
  assert.ok(angleBetween(noseOf(ship), FORWARD) < 0.01, 'looking around must not turn the ship')
  assert.ok(distance(ship.position, vec3()) < 1)

  fly(world, id, { sight: look(BACK), throttle: 1 }, 5)
  assert.ok(angleBetween(noseOf(ship), BACK) < 0.05, 'under power the nose follows')
  assert.ok(ship.position.z > 200, 'the ship flies where the pilot looks')
  assert.ok(Math.abs(speedOf(ship) - SHIPS.ironclad.maxSpeed) < 6)
})

test('on the bridge the hull follows the look even when it stands still', () => {
  const { world, ship, id } = emptyWorld()
  fly(world, id, { sight: look(RIGHT, true) }, 5)
  assert.ok(angleBetween(noseOf(ship), RIGHT) < 0.05)
  assert.ok(speedOf(ship) < 1)
})

test('a ship leaves for the look at once instead of waiting for its hull', () => {
  const { world, ship, id } = emptyWorld()
  fly(world, id, { sight: look(RIGHT), throttle: 1 }, 0.8)
  assert.ok(angleBetween(ship.velocity, RIGHT) < angleBetween(noseOf(ship), RIGHT) - 0.2, 'it slides into the turn')
})

/** Where a pilot who looks to the right ends up going. */
const directionOf = (input) => {
  const { world, ship, id } = emptyWorld()
  fly(world, id, { sight: look(RIGHT), ...input }, 2)
  return normalize(ship.velocity)
}

test('sideways, up and back are meant the way the pilot sees them', () => {
  assert.ok(angleBetween(directionOf({ strafe: 1 }), BACK) < 0.05, 'looking to the right, right is where back was')
  assert.ok(angleBetween(directionOf({ lift: 1 }), UP) < 0.05)
  assert.ok(directionOf({ throttle: -1 }).x < -0.6, 'S backs away from what the pilot looks at')
})

test('shots land under the crosshair, no matter where the ship points or how it slides', () => {
  for (const point of [vec3(0, 40, -420), vec3(380, -60, 90), vec3(-70, 130, 400), vec3(120, -330, -60)]) {
    const { world, ship, id } = emptyWorld()
    const rock = { id: 'test', kind: 'lumps', position: point, radius: 26, ore: null, pieces: 0 }
    plantRocks(world, [rock])
    ship.velocity = scale(RIGHT, 70)
    const drift = () => Object.assign(ship, { position: vec3(), velocity: scale(RIGHT, 70) })
    const events = fly(world, id, { sight: lookAt(point), fire: true }, 1.1, drift)
    const fired = events.filter(({ type }) => type === 'gunFired').length
    const hits = events.filter(({ type }) => type === 'rockHit' || type === 'rockBroken').length
    assert.ok(hits > fired * 0.4, `${JSON.stringify(point)}: ${hits} of ${fired}`)
  }
})

test('the target is whoever is closest to the crosshair, even behind the ship', () => {
  const { world, ship, id } = emptyWorld()
  addDummy(world, vec3(0, 0, -400))
  const behind = addDummy(world, vec3(60, 20, 500))
  fly(world, id, { sight: lookAt(behind.position) }, 0.1, () => Object.assign(behind, { position: vec3(60, 20, 500) }))
  assert.equal(ship.targetId, behind.id)
})

test('every hull can shoot in every direction, and never through itself', () => {
  for (const hull of Object.keys(HULLS)) {
    const { hardpoints } = SHIPS[hull]
    for (const direction of [FORWARD, BACK, RIGHT, scale(RIGHT, -1), UP, scale(UP, -1), normalize(vec3(1, -2, 1))]) {
      const { world, ship, id } = emptyWorld({ fit: { ...FACTORY_FIT, hull } })
      const events = fly(world, id, { sight: lookAt(scale(direction, 600)), fire: true }, 1.2, () => Object.assign(ship, { position: vec3() }))
      const used = new Set(events.filter(({ type }) => type === 'gunFired').map(({ hardpoint }) => hardpoint))
      assert.ok(used.size > 0, `${hull} cannot shoot towards ${JSON.stringify(direction)}`)
      for (const i of used) {
        const { up, blind } = hardpoints[i]
        assert.ok(angleBetween(up, direction) < 1.9, `${hull}: turret ${i} shoots through its own deck`)
        assert.ok(!blind || angleBetween(blind, direction) > 0.7, `${hull}: turret ${i} shoots through the tower`)
      }
    }
  }
})

test('a tower is hit from top to bottom, not from bow to stern', () => {
  const { ship } = emptyWorld({ fit: { ...FACTORY_FIT, hull: 'obelisk' } })
  const { stretch } = SHIPS.obelisk
  const heights = spheresOf(ship).map(({ y }) => y)
  assert.equal(Math.max(...heights), stretch)
  assert.equal(Math.min(...heights), -stretch)
  assert.ok(spheresOf(ship).every(({ x, z }) => x === 0 && z === 0))
})

test('missiles start towards the crosshair as well', () => {
  const { world, ship, id } = emptyWorld()
  const point = addScaled(vec3(), RIGHT, 700)
  fly(world, id, { sight: lookAt(point), missile: true }, 0.1)
  const [missile] = world.projectiles
  assert.equal(missile.kind, 'missile')
  assert.ok(angleBetween(sub(missile.velocity, ship.velocity), sub(point, missile.position)) < 0.1)
})
