import type { WebGLRenderer } from 'three'
import type { Finishes } from '../../ships/finish/finishes.ts'
import { type Coating, finishStructure, type Section, type SectionShape } from '../structure.ts'
import { buildVertebra } from './arm.ts'
import { buildBody, buildDoor } from './body.ts'
import { buildCovert, buildEyedPlume, buildPlume } from './feathers.ts'
import { createFire, type Fire } from './fire.ts'
import { addHead } from './head.ts'

// The boss of the raid, taken apart into pieces that move on their own.

export interface FirebirdShape {
  body: SectionShape
  /** The right one and its mirror image. */
  doors: [SectionShape, SectionShape]
  plume: SectionShape
  eyedPlume: SectionShape
  covert: SectionShape
  vertebra: SectionShape
  /** Burns in the seams of every piece. */
  fires: Fire[]
}

export function buildFirebird(renderer: WebGLRenderer, finishes: Finishes): FirebirdShape {
  const fires = [createFire(), createFire()]
  const single: Coating = { coat: finishes.paint(), metal: finishes.metal, glow: fires[0].material }
  const repeated: Coating = { coat: finishes.paint(), metal: finishes.swarmMetal, glow: fires[1].material }
  const finish = (section: Section, look: Coating): SectionShape => finishStructure(renderer, [section], look)[0]
  const body = buildBody()
  addHead(body)
  const door = buildDoor()
  return {
    body: finish(body, single),
    doors: [finish(door, single), finish(door.mirror(), single)],
    plume: finish(buildPlume(), repeated),
    eyedPlume: finish(buildEyedPlume(), repeated),
    covert: finish(buildCovert(), repeated),
    vertebra: finish(buildVertebra(), repeated),
    fires,
  }
}
