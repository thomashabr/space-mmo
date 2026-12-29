import { PLACES } from '../atlas.ts'
import { BLOCK, blockOf, cellAt, type CellIndex, crowdAt, diceOf, FIELD_CELL, middleOf, type SeededDice } from '../cells.ts'
import { isClosed } from '../clearings.ts'
import { anyBlock, mountainsNear, rocksInCell, somewhereIn, spotInView, touches } from '../fields.ts'
import { add, cross, lookRotation, mix, normalize, type Quat, scale, sub, UP, type Vec3, vec3 } from '../math.ts'
import { random, randomBetween, randomDirection } from '../random.ts'
import type { DriftSpec } from '../systems/system.ts'
import type { Flotsam, FlotsamKind, GroupKind, PlaceId, Rock, Sphere, World } from '../types.ts'
import { GROUP_REACH, GROUPS, type Member } from './groups.ts'
import { FLOTSAM } from './kinds.ts'

// Everything that floats between the rocks. It is found the same way as they are, see src/sim/cells.ts.

/** Keeps the dice of single things and of groups apart from those of the rocks. */
const LONERS = 17
const CROWDS = 131
const SIGHTS = 59

export const isFlotsam = (body: Sphere): body is Flotsam => 'thing' in body

/** Where something is by now. The living follow the same rounds for all eternity. */
export function whereabouts({ thing, home, beat }: Pick<Flotsam, 'thing' | 'home' | 'beat'>, time: number): Vec3 {
  const { roam } = FLOTSAM[thing]
  if (!roam) return home
  const angle = (time / roam.seconds + beat) * Math.PI * 2
  return vec3(home.x + Math.cos(angle) * roam.across, home.y + Math.sin(angle * 2) * roam.up, home.z + Math.sin(angle) * roam.across * 0.7)
}

/** Turned in any way, or only to any side. */
const facingOf = (dice: SeededDice, isUpright: boolean): Quat => {
  const up = isUpright ? UP : randomDirection(dice)
  return lookRotation(normalize(cross(up, randomDirection(dice))), up)
}

function float(id: string, { thing, offset, size, facing, spin, beat }: Member, middle: Vec3, dice: SeededDice): Flotsam {
  const { size: sizes, core, tumble, upright = false, soft = false } = FLOTSAM[thing]
  // Large ones are rare.
  const reach = size ?? mix(...sizes, random(dice) ** 1.6)
  const home = add(middle, offset)
  return {
    id,
    thing,
    home,
    position: home,
    size: reach,
    radius: reach * core,
    yields: soft,
    facing: facing ?? facingOf(dice, upright),
    spin: spin ?? scale(randomDirection(dice), randomBetween(dice, ...tumble)),
    beat: beat ?? random(dice),
    tint: random(dice),
  }
}

/** Rocks that may reach into a ball. */
function rocksAround(place: PlaceId, { position, radius }: Sphere): Rock[] {
  const reach = vec3(radius, radius, radius)
  const [low, high] = [cellAt(sub(position, reach)), cellAt(add(position, reach))]
  const rocks: Rock[] = []
  for (let x = low[0]; x <= high[0]; x++) {
    for (let y = low[1]; y <= high[1]; y++) {
      for (let z = low[2]; z <= high[2]; z++) rocks.push(...mountainsNear(place, [x, y, z]), ...rocksInCell(place, x, y, z))
    }
  }
  return rocks
}

/** Stops along a round, close enough to notice every rock on the way. */
const STOPS = 14
/** Whoever does not get farther than this is taken for a larger ball instead. */
const SHORT_WAY = 60

/** Whether there is room for something and for wherever it goes. */
function hasRoom(place: PlaceId, one: Flotsam): boolean {
  const { roam } = FLOTSAM[one.thing]
  const isFree = (position: Vec3, radius: number): boolean => {
    const ball = { position, radius }
    return !isClosed(place, ball) && !rocksAround(place, ball).some((rock) => touches(rock, ball, 8))
  }
  if (!roam) return isFree(one.home, one.size)
  if (roam.across <= SHORT_WAY) return isFree(one.home, one.size + Math.max(roam.across, roam.up))
  return Array.from({ length: STOPS }, (_, i) => whereabouts(one, (i / STOPS) * roam.seconds)).every((stop) => isFree(stop, one.size))
}

function gather(place: PlaceId, id: string, kind: DriftSpec['groups'][number], middle: Vec3, dice: SeededDice): Flotsam[] {
  return GROUPS[kind](dice)
    .map((member, i) => float(`${id} ${i}`, member, middle, dice))
    .filter((one) => hasRoom(place, one))
}

/** Groups are larger than cells, and every cell of a block asks for the same one. */
const known = new Map<string, Flotsam[]>()
const MOST_KNOWN = 6000

function remember(id: string, find: () => Flotsam[]): Flotsam[] {
  let group = known.get(id)
  if (!group) {
    if (known.size > MOST_KNOWN) known.clear()
    group = find()
    known.set(id, group)
  }
  return group
}

/** The group of a block, which lies completely inside of it. */
const groupIn = (place: PlaceId, { groups, chance }: DriftSpec, [x, y, z]: CellIndex): Flotsam[] =>
  remember(`${place} ${x} ${y} ${z} group`, () => {
    const dice = diceOf(place, x, y, z, CROWDS)
    const middle = somewhereIn(dice, middleOf([x, y, z], BLOCK), BLOCK / 2 - GROUP_REACH)
    if (groups.length === 0 || random(dice) > chance * crowdAt(place, middle)) return []
    return gather(place, `${place} ${x} ${y} ${z} group`, groups[Math.floor(random(dice) * groups.length)], middle, dice)
  })

/** The middle of some group, if possible one of these kinds. Null when nothing was found in time. */
export function findGroup(world: World, wanted?: readonly GroupKind[]): Vec3 | null {
  const { drift } = PLACES[world.place]
  if (!drift) return null
  for (let attempt = 0; attempt < 260; attempt++) {
    const [x, y, z] = anyBlock(world)
    // The same dice as in `groupIn`, but without gathering anything that is not wanted.
    const dice = diceOf(world.place, x, y, z, CROWDS)
    const middle = somewhereIn(dice, middleOf([x, y, z], BLOCK), BLOCK / 2 - GROUP_REACH)
    if (random(dice) > drift.chance * crowdAt(world.place, middle)) continue
    const kind = drift.groups[Math.floor(random(dice) * drift.groups.length)]
    if (wanted && !wanted.includes(kind)) continue
    if (groupIn(world.place, drift, [x, y, z]).length > 4) return middle
  }
  return null
}

/** Groups that were put into the view of whoever arrives. */
const sightsOf = (place: PlaceId, { sights }: DriftSpec): Flotsam[] =>
  remember(`${place} sights`, () => sights.flatMap(({ group, luck = 0, ...spot }, i) => gather(place, `${place} sight ${i}`, group, spotInView(place, spot), diceOf(place, i, SIGHTS + luck))))

function lonerIn(place: PlaceId, { loners, density }: DriftSpec, [x, y, z]: CellIndex): Flotsam[] {
  const middle = middleOf([x, y, z])
  const dice = diceOf(place, x, y, z, LONERS)
  if (random(dice) > density * crowdAt(place, middle)) return []
  const thing = loners[Math.floor(random(dice) * loners.length)]
  const loner = float(`${place} ${x} ${y} ${z} loner`, { thing, offset: somewhereIn(dice, vec3(), FIELD_CELL / 2 - FLOTSAM[thing].size[1]) }, middle, dice)
  return hasRoom(place, loner) ? [loner] : []
}

/** Everything that may turn up at a place. What a group is made of does not depend on its dice, only how much of it. */
export function thingsAt(place: PlaceId): FlotsamKind[] {
  const { drift } = PLACES[place]
  if (!drift) return []
  const groups = new Set([...drift.groups, ...drift.sights.map(({ group }) => group)])
  return [...new Set([...drift.loners, ...[...groups].flatMap((group) => GROUPS[group](diceOf(place)).map(({ thing }) => thing))])]
}

export function flotsamInCell(place: PlaceId, cell: CellIndex): Flotsam[] {
  const { drift } = PLACES[place]
  if (!drift) return []
  const isHere = ({ home }: Flotsam): boolean => cellAt(home).every((value, i) => value === cell[i])
  return [...lonerIn(place, drift, cell), ...[...groupIn(place, drift, blockOf(cell)), ...sightsOf(place, drift)].filter(isHere)]
}
