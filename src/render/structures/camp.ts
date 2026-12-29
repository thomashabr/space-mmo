import { type BufferGeometry, Matrix4, Vector3 } from 'three'
import { BIT, SHAFT } from '../../sim/landmarks/key.ts'
import { addDish, addMast, at, type HullBox, LAMP } from '../ships/hulls/fittings.ts'
import { createDice, type Dice } from '../ships/kit/dice.ts'
import { beam, block, pipe } from '../ships/kit/parts.ts'
import { SWATCH } from '../ships/kit/plating.ts'
import { TONE } from '../ships/kit/tones.ts'
import type { Chore } from './building.ts'
import type { LargeCoat } from './coats.ts'

// Whoever wanted to move the key has built a camp on its shaft. Next to houses and
// ladders the eye can tell how large it is.

export const CAMP_LOOK: LargeCoat = { colors: ['#d5cdbc', '#8f9698', '#c8502c', '#2b2e31'], finish: { roughness: 1, wear: 0.8, grime: 1, lamps: 3 } }

/** Meters between two poles of the scaffold, and between two of its floors. */
const BAY = 15
const FLOOR = 13

export const CAMP: readonly Chore[] = [
  (camp) => addScaffold(camp, at(-30, SHAFT.radius - 8, 604), [4, 3, 9], createDice(818)),
  (camp) => addScaffold(camp, at(-BIT.thickness - 16, BIT.star.y - 104, 690), [1, 2, 5], createDice(202)),
  (camp) => {
    addHouses(camp, createDice(77))
    addCrane(camp, at(18, SHAFT.radius + 34, 762), at(74, -118, 762))
    addMast(camp, at(-14, SHAFT.radius + 34, 618), 58, { bars: 4, width: 0.9 })
    addDish(camp, at(20, SHAFT.radius + 34, 640), 9, at(0.5, 0.8, -0.3))
  },
]

/** Poles, floors and braces. `counts` are its bays to the right, up and along the shaft. */
function addScaffold(camp: HullBox, corner: Vector3, [wide, high, long]: readonly [number, number, number], dice: Dice): void {
  const knot = (x: number, y: number, z: number): Vector3 => at(corner.x + x * BAY, corner.y + y * FLOOR, corner.z + z * BAY)
  const [poles, braces, floors, lamps]: BufferGeometry[][] = [[], [], [], []]
  for (let x = 0; x <= wide; x++) {
    for (let z = 0; z <= long; z++) {
      // Nobody ever finishes the top floor.
      const top = high - (dice() < 0.3 ? 1 : 0)
      poles.push(beam(knot(x, 0, z), knot(x, top + 0.2, z), 0.8, 0.8))
      if (dice() < 0.34) lamps.push(block(1.1, 1.1, 1.1, 0.2).translate(...knot(x, top + 0.26, z).toArray()))
      for (let y = 1; y <= top; y++) {
        if (x < wide) braces.push(beam(knot(x, y, z), knot(x + 1, y, z), 0.5, 0.5))
        if (z < long) braces.push(beam(knot(x, y, z), knot(x, y, z + 1), 0.5, 0.5))
        if (z < long && dice() < 0.4) braces.push(beam(knot(x, y - 1, z), knot(x, y, z + 1), 0.4, 0.4))
        if (x < wide && z < long && dice() < 0.62) floors.push(block(BAY * 0.96, 0.6, BAY * 0.98, 0.1).translate(...knot(x + 0.5, y, z + 0.5).toArray()))
      }
    }
  }
  camp.add('metal', poles, { color: TONE.titanium }).add('metal', braces, { color: TONE.steel }).add('works', floors, { color: TONE.steel }).add('glow', lamps, { color: LAMP.cabin })
}

/** Containers with windows, some of them on top of each other. */
function addHouses(camp: HullBox, dice: Dice): void {
  const ground = SHAFT.radius - 8 + FLOOR * 2 + 0.5
  for (let i = 0; i < 9; i++) {
    const [width, height, length] = [11, 5.4, 10 + dice() * 9]
    const place = new Matrix4().makeRotationY(dice() < 0.3 ? Math.PI / 2 : 0).setPosition(-22 + (i % 3) * 16, ground + height / 2 + (i > 6 ? height : 0), 616 + Math.floor(i / 3) * 38 + dice() * 9)
    const put = (part: BufferGeometry): BufferGeometry => part.applyMatrix4(place)
    camp.add('paint', put(block(width, height, length, 0.4)), { swatch: [SWATCH.main, SWATCH.accent, SWATCH.second][i % 3] })
    camp.add('metal', put(block(width * 0.5, 1.2, length * 0.4, 0.2).translate(0, height / 2 + 0.5, 0)), { color: TONE.gunmetal })
    const windows = Math.floor(length / 3.4)
    camp.add('glow', [-1, 1].flatMap((side) => Array.from({ length: windows }, (_, k) => put(block(0.3, 1.5, 1.9, 0.05).translate(side * (width / 2 + 0.05), 0.4, (k - (windows - 1) / 2) * 3.2)))), { color: LAMP.cabin })
  }
}

/** Lets a crate down along the bit. */
function addCrane(camp: HullBox, foot: Vector3, hook: Vector3): void {
  const top = foot.clone().add(at(0, 44, 0))
  const tip = at(hook.x, top.y + 9, hook.z)
  const back = foot.clone().add(at(-34, 40, 0))
  camp.add('metal', [beam(foot, top, 3, 3), beam(back, tip, 2.2, 2.6)], { color: TONE.titanium })
  camp.add('metal', [pipe([top.clone().add(at(0, 14, 0)), tip], 0.35, 5), pipe([top.clone().add(at(0, 14, 0)), back], 0.35, 5), pipe([tip, hook], 0.4, 5), beam(top, top.clone().add(at(0, 14, 0)), 1.4, 1.4)], { color: TONE.steel })
  camp.add('paint', [block(9, 7, 9, 0.5).translate(back.x + 4, back.y - 3, back.z)], { swatch: SWATCH.dark })
  camp.add('paint', block(8, 8, 17, 0.5).translate(hook.x, hook.y - 5, hook.z), { swatch: SWATCH.accent })
  camp.add('glow', [block(1.6, 1.6, 1.6, 0.2).translate(tip.x, tip.y + 1.6, tip.z), block(1.2, 1.2, 1.2, 0.2).translate(hook.x, hook.y, hook.z)], { color: LAMP.port })
}
