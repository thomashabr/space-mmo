import { Color, type Vector3, type WebGLRenderer } from 'three'
import type { FlagshipKind, GiantKind } from '../../sim/types.ts'
import { LIGHT } from '../palette.ts'
import type { Finishes } from '../ships/finish/finishes.ts'
import { createGlow } from '../ships/finish/materials.ts'
import type { Nozzle } from '../ships/hulls/fittings.ts'
import { buildBonebreaker, BONEBREAKER_NOZZLE_RADIUS, BONEBREAKER_NOZZLES } from './bonebreaker.ts'
import { mixPaint, paintBuilding, raise } from './building.ts'
import { BURNT_GATE_COAT, GATE_COAT, GATE_LIGHTS, type LargeCoat, PIRATE_COAT, STATION_COAT, WRECK_COAT } from './coats.ts'
import { buildFirebird, type FirebirdShape } from './firebird/index.ts'
import { buildAnchor, buildGateSegment, buildTornEnd } from './gate-segment.ts'
import { buildMarabou, MARABOU_NOZZLE_RADIUS, MARABOU_NOZZLES } from './marabou.ts'
import { buildStation } from './station.ts'
import { type Coating, finishStructure, type SectionShape } from './structure.ts'
import { buildWreck } from './wreck.ts'

export interface GiantShape {
  sections: SectionShape[]
  nozzles: Nozzle[]
}

/** Pieces of a gate. They are only ever drawn in copies. */
export interface GateShape {
  /** They take turns around the hoop. */
  segments: SectionShape[]
  tornEnd: SectionShape
  anchor: SectionShape
}

export interface Structures {
  /** Those of the pirates. Flagships come from a yard of their own. */
  giants: Record<Exclude<GiantKind, FlagshipKind>, GiantShape>
  station: SectionShape
  wreck: SectionShape
  gate: GateShape
  /** The gate somebody slept in. */
  burntGate: GateShape
  firebird: FirebirdShape
}

/** Brightness of windows and lamps on buildings, and of the light in the seams of a gate. */
const LAMPS = 3.2
const VEINS = 3.6

const nozzlesAt = (positions: Vector3[], radius: number): Nozzle[] => positions.map((position) => ({ position, radius }))

/** Builds everything too large to be a ship. */
export function createStructures(renderer: WebGLRenderer, finishes: Finishes): Structures {
  const covered = (look: LargeCoat, light: Color): Coating => ({ coat: mixPaint(finishes, look).armor, metal: finishes.metal, glow: createGlow(light, 1.6) })
  const pirate = covered(PIRATE_COAT, LIGHT.foe)
  const { gate, burntGate } = createGates(renderer, finishes)
  return {
    giants: {
      bonebreaker: { sections: finishStructure(renderer, buildBonebreaker(), pirate), nozzles: nozzlesAt(BONEBREAKER_NOZZLES, BONEBREAKER_NOZZLE_RADIUS) },
      marabou: { sections: finishStructure(renderer, buildMarabou(), pirate), nozzles: nozzlesAt(MARABOU_NOZZLES, MARABOU_NOZZLE_RADIUS) },
    },
    station: paintBuilding(raise(renderer, buildStation()), mixPaint(finishes, STATION_COAT), finishes, createGlow(new Color('#ffffff'), LAMPS)),
    wreck: finishStructure(renderer, buildWreck(), covered(WRECK_COAT, LIGHT.friend))[0],
    gate,
    burntGate,
    firebird: buildFirebird(renderer, finishes),
  }
}

/** The same stones twice, asleep in the cold and on fire. */
function createGates(renderer: WebGLRenderer, finishes: Finishes): Record<'gate' | 'burntGate', GateShape> {
  const segments = [7, 57, 97].map((seed) => raise(renderer, buildGateSegment(seed)))
  const tornEnd = raise(renderer, buildTornEnd())
  const anchor = raise(renderer, buildAnchor())
  // Copies need materials of their own, see `swarmMetal`.
  const machinery = { works: finishes.pipework({}), metal: finishes.swarmMetal, glass: finishes.glass }
  const paintAll = (look: LargeCoat, light: Color): GateShape => {
    const mixed = mixPaint(finishes, look)
    const glow = createGlow(light, VEINS)
    return {
      segments: segments.map((shapes) => paintBuilding(shapes, mixed, machinery, glow)),
      tornEnd: paintBuilding(tornEnd, mixed, machinery, glow),
      anchor: paintBuilding(anchor, mixed, machinery, glow),
    }
  }
  return { gate: paintAll(GATE_COAT, new Color(GATE_LIGHTS.cold)), burntGate: paintAll(BURNT_GATE_COAT, new Color(GATE_LIGHTS.ember)) }
}
