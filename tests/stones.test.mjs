import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PLACE_IDS, PLACES } from '../src/sim/atlas.ts'
import { SHIPS } from '../src/sim/config.ts'
import { cellsAround } from '../src/sim/cells.ts'
import { rocksInCell } from '../src/sim/fields.ts'
import { BIT, BOW, ringAt } from '../src/sim/landmarks/key.ts'
import { ribs, spineAt } from '../src/sim/landmarks/whale.ts'
import { addScaled, distance, lengthOf, lookRotation, normalize, rotate, scale, sub, vec3 } from '../src/sim/math.ts'
import { HULLS } from '../src/sim/parts.ts'
import { randomDirection } from '../src/sim/random.ts'
import { isShaped, poseOf, surfaceOf } from '../src/sim/rocks.ts'
import { clearanceOf, entryInto, onLandmark, solidsOf } from '../src/sim/solids.ts'
import { REACH, reachOfStone, STONES } from '../src/sim/stones/index.ts'
import { emptyWorld, enter, fly, plantRocks } from './helpers.mjs'

const directions = Array.from({ length: 1500 }, ((dice) => () => randomDirection(dice))({ randomState: 5 }))
const rockOf = (kind, radius, position = vec3(0, 0, -900)) => ({ id: `${kind} ${radius}`, kind, position, radius, ore: null, pieces: 0 })

/** Which way the axis of a flat stone points once the rock lies as it does. */
function faceOf(rock) {
  const { axis, phase } = poseOf(rock)
  const [s, c] = [Math.sin(phase / 2), Math.cos(phase / 2)]
  return rotate({ x: axis.x * s, y: axis.y * s, z: axis.z * s, w: c }, vec3(0, 1, 0))
}

test('every stone fills its sphere and never sticks out of it', () => {
  for (const [kind, { stones, boulders }] of Object.entries(STONES)) {
    assert.ok(boulders.every((i) => stones[i]), kind)
    for (const [i, stone] of stones.entries()) {
      const farthest = Math.max(...directions.map(({ x, y, z }) => reachOfStone(stone, x, y, z)))
      assert.ok(farthest <= REACH.most * 1.08, `${kind} ${i} reaches ${farthest.toFixed(2)}`)
      assert.ok(farthest > 0.84, `${kind} ${i} is much smaller than its sphere`)
      assert.ok(directions.every(({ x, y, z }) => reachOfStone(stone, x, y, z) > 0), `${kind} ${i} has a hole in its middle`)
    }
  }
})

test('every field keeps to its own kind of stones', () => {
  for (const place of PLACE_IDS) {
    const { field, arrival } = PLACES[place]
    if (!field) continue
    const rocks = [...cellsAround(place, arrival.position, 1500)].flatMap((cell) => rocksInCell(place, ...cell))
    assert.ok(rocks.length > 0, place)
    assert.ok(rocks.every(({ kind }) => kind === (field.stones ?? 'lumps')), place)
  }
})

test('no shot slips through a shard, however thin it is', () => {
  for (const radius of [15, 40, 120, 320]) {
    for (let i = 0; i < 12; i++) {
      const rock = rockOf('shards', radius, vec3(i * 37, i * 11, -900))
      const face = faceOf(rock)
      const aside = normalize(sub(vec3(1, 0.3, 0.2), scale(face, face.x + 0.3 * face.y + 0.2 * face.z)))
      for (const away of [0, 0.2, 0.34]) {
        // Some have a break this close to their middle.
        if (surfaceOf(rock, aside) < radius * (away + 0.06)) continue
        const middle = addScaled(rock.position, aside, radius * away)
        for (const side of [-1, 1]) {
          const [from, to] = [addScaled(middle, face, side * radius * 2), addScaled(middle, face, -side * radius * 2)]
          assert.notEqual(entryInto(rock, from, to), null, `radius ${radius}, ${away} from the middle`)
        }
      }
    }
  }
})

test('beside a shard there is room to fly, although its sphere is in the way', () => {
  const rock = rockOf('shards', 300)
  const face = faceOf(rock)
  const near = scale(face, 120)
  const { gap, outward } = clearanceOf(rock, near)
  assert.ok(gap > 40 && gap < 120, `${gap.toFixed(0)} m`)
  assert.ok(outward.x * face.x + outward.y * face.y + outward.z * face.z > 0.85, 'the way out leads away from the face')
})

test('a ship bounces off the face of a shard and stays on its side', () => {
  const { world, ship, id } = emptyWorld()
  const rock = rockOf('shards', 260)
  plantRocks(world, [rock])
  const face = faceOf(rock)
  ship.position = addScaled(rock.position, face, 420)
  ship.orientation = lookRotation(scale(face, -1))
  let closest = Infinity
  const events = fly(world, id, { throttle: 1 }, 6, () => {
    const offset = sub(ship.position, rock.position)
    closest = Math.min(closest, offset.x * face.x + offset.y * face.y + offset.z * face.z)
  })
  assert.ok(events.some(({ type }) => type === 'collision'))
  assert.ok(closest > SHIPS[ship.kind].radius, `came as close as ${closest.toFixed(0)} m`)
  assert.ok(closest < 120, `the sphere around the shard stopped it already, ${closest.toFixed(0)} m away`)
})

test('rocks with a real shape hold still, all others tumble', () => {
  for (const kind of Object.keys(STONES)) {
    for (const radius of [10, 30, 60, 130]) {
      const rock = rockOf(kind, radius)
      assert.equal(poseOf(rock).speed === 0, isShaped(rock), `${kind} ${radius}`)
      if (!isShaped(rock)) assert.equal(surfaceOf(rock, vec3(1, 2, 3)), radius)
    }
  }
})

/** Whether a sphere of this radius can fly along a path without touching anything. */
function isFree(solids, path, radius) {
  return path.every((point) => solids.every((solid) => distance(point, solid.position) > solid.radius + radius))
}

test('ships fit through the ribs of the whale and through the rings of the key', () => {
  const widest = Math.max(...Object.keys(HULLS).map((hull) => SHIPS[hull].radius))
  const whale = PLACES.whalefall.landmarks[0]
  const chest = Array.from({ length: 40 }, (_, i) => {
    const { share, height } = ribs[0]
    const at = spineAt(share + (i / 39) * (ribs.at(-1).share - share))
    return onLandmark(whale, vec3(at.x, at.y - height * 0.5, at.z))
  })
  assert.ok(isFree(solidsOf(enter('whalefall').world), chest, widest + 20))

  const key = PLACES.lostkey.landmarks[0]
  for (const degrees of BOW.angles) {
    const { y, z } = ringAt(degrees)
    const through = Array.from({ length: 21 }, (_, i) => onLandmark(key, vec3((i - 10) * 20, y, z)))
    assert.ok(isFree(solidsOf(enter('lostkey').world), through, widest + 20), `ring at ${degrees} degrees`)
  }
})

test('the star in the bit of the key is a hole, the metal around it is not', () => {
  const key = PLACES.lostkey.landmarks[0]
  const solids = solidsOf(enter('lostkey').world).filter(({ pieces }) => pieces === undefined)
  const shoot = (y, z) => solids.some((solid) => entryInto(solid, onLandmark(key, vec3(-300, y, z)), onLandmark(key, vec3(300, y, z))) !== null)
  assert.ok(!shoot(BIT.star.y, BIT.star.z))
  assert.ok(shoot(-80, BIT.star.z))
  assert.ok(shoot(BIT.star.y, BIT.from + 30))
})

test('pirates never wait inside of something', () => {
  for (const place of PLACE_IDS) {
    const solids = solidsOf(enter(place, { level: 20 }).world)
    for (const { post } of PLACES[place].guards) {
      for (const solid of solids) assert.ok(lengthOf(sub(solid.position, post)) > solid.radius + 60, `${place}: ${JSON.stringify(post)}`)
    }
  }
})
