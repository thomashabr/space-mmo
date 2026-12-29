import { Color, type Material, type WebGLRenderer } from 'three'
import type { LandmarkKind } from '../../sim/types.ts'
import { type CastFinish, castSheets, createCast } from '../flotsam/cast.ts'
import { dress, LAMP_POWER, type Shapes, shapesOf, solidsOf } from '../ships/dressing.ts'
import type { Finishes } from '../ships/finish/finishes.ts'
import { createGlow } from '../ships/finish/materials.ts'
import { ShadeJob } from '../ships/finish/occlusion.ts'
import { type Chore, createBuilding, mixPaint } from './building.ts'
import { CUTTER_PARTS, HORN_LOOK, HORNS, STEEL_LOOK } from './bull-cutter.ts'
import { BULL, BULL_LOOK } from './bull.ts'
import { CAMP, CAMP_LOOK } from './camp.ts'
import type { LargeCoat } from './coats.ts'
import { KEY, KEY_LOOK } from './key.ts'
import { REEF, REEF_LOOK } from './reef.ts'
import { enlargeDetails, type SectionPart } from './structure.ts'
import { BONE_LOOK, WHALE } from './whale.ts'

// Things that lie in only one place of the galaxy. Nobody should have to wait for them when
// the game starts, so they are built while somebody is on the way there.

export type Colossus = Exclude<LandmarkKind, 'station' | 'gate' | 'wreck' | 'city'>

/** Everything that wears the same look, either plated like a ship or cast in one piece. */
interface Piece {
  chores: readonly Chore[]
  look: LargeCoat | CastFinish
  /** How many times larger its seams and screws are than those of a ship. */
  details?: number
}

const PIECES: Record<Colossus, Piece[]> = {
  key: [{ chores: KEY, look: KEY_LOOK }, { chores: CAMP, look: CAMP_LOOK }],
  whale: [{ chores: WHALE, look: BONE_LOOK }, { chores: REEF, look: REEF_LOOK }],
  drill: [{ chores: BULL, look: BULL_LOOK, details: 1.6 }, { chores: CUTTER_PARTS, look: STEEL_LOOK }, { chores: HORNS, look: HORN_LOOK }],
}

export const isColossus = (kind: LandmarkKind): kind is Colossus => kind in PIECES

const VIEWS_PER_FRAME = 4

/** Builds one of them. Whatever happens between two steps fits into a frame. */
export function* raiseColossus(renderer: WebGLRenderer, finishes: Finishes, kind: Colossus): Generator<undefined, Promise<SectionPart[]>> {
  const pieces: { shapes: Shapes; look: Piece['look'] }[] = []
  for (const { chores, look, details = 1 } of PIECES[kind]) {
    const building = createBuilding()
    for (const chore of chores) {
      chore(building)
      yield
    }
    const shapes = shapesOf(building)
    for (const shape of solidsOf(shapes)) enlargeDetails(shape, details)
    pieces.push({ shapes, look })
    yield
  }
  const shade = new ShadeJob(renderer, pieces.flatMap(({ shapes }) => solidsOf(shapes)), VIEWS_PER_FRAME)
  while (!shade.isMeasured) {
    shade.work()
    yield
  }
  const lamps = createGlow(new Color('#ffffff'), LAMP_POWER)
  return shade.collectLater().then(() => pieces.flatMap(({ shapes, look }) => dress(shapes, 'patina' in look ? pour(look, shapes, finishes) : mixPaint(finishes, look), finishes, lamps)))
}

/** Castings know in every corner how worn it is and how much of the sky it sees. */
function pour(look: CastFinish, { paint }: Shapes, finishes: Finishes): Record<'armor' | 'decks', Material> {
  paint?.setAttribute('aSheet', castSheets(paint))
  const armor = finishes.adopt(createCast(look, true))
  return { armor, decks: armor }
}
