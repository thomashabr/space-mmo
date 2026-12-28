import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placeLabels } from '../src/ui/label-layout.ts'

const ROOM = { left: 0, top: 0, right: 400, bottom: 800 }
const star = (x, y) => ({ x, y, radius: 15, reach: 15, width: 100, height: 20 })
const touch = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

test('a name stands on the right as long as there is room', () => {
  const labels = placeLabels([star(100, 100), star(100, 300)], ROOM, [])
  assert.deepEqual(labels.map(({ side }) => side), ['right', 'right'])
})

test('names turn away from the edge and from whatever lies on the map', () => {
  assert.equal(placeLabels([star(380, 400)], ROOM, [])[0].side, 'left')
  const card = { left: 200, top: 0, right: 400, bottom: 800 }
  assert.equal(placeLabels([star(180, 400)], ROOM, [card])[0].side, 'left')
})

test('names of a crowded map never cover each other or a star', () => {
  const stars = [star(60, 200), star(350, 210), star(200, 300), star(330, 360), star(240, 400), star(50, 400), star(170, 450)]
  const labels = placeLabels(stars, ROOM, [])
  for (const [i, { box }] of labels.entries()) {
    assert.ok(box.left >= ROOM.left && box.right <= ROOM.right, `name ${i} is cut off`)
    for (const [j, other] of labels.entries()) if (i !== j) assert.ok(!touch(box, other.box), `names ${i} and ${j} cover each other`)
    for (const { x, y } of stars) assert.ok(!touch(box, { left: x - 15, top: y - 15, right: x + 15, bottom: y + 15 }), `name ${i} covers a star`)
  }
})
