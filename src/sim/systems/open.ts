import { UP, vec3 } from '../math.ts'
import { type DriftSpec, EMPTY, type FieldSpec, type PlaceSpec } from './system.ts'

/** Most of space is empty. What little there is of rocks and wrecks lies far apart. */
const SPARSE = { rocks: 0.05, mountains: 0.16, loners: 0.05, groups: 0.24 }

/** The emptiness between the places of a system: a little of everything that is found in them, and nothing of its own. */
export function openSpace(places: readonly PlaceSpec[]): PlaceSpec {
  const drifts = places.flatMap(({ drift }) => drift ?? [])
  const field = places.find((place) => place.field)?.field ?? null
  const mean = places.reduce((sum, { danger }) => sum + danger, 0) / places.length
  return {
    ...EMPTY,
    // The world knows where it really is, see `World.origin`.
    position: vec3(),
    arrival: { position: vec3(0, 40, 0), heading: vec3(0, 0, -1) },
    danger: Math.max(1, Math.round(mean)),
    drift: driftOf(drifts),
    field: field && thinOut(field),
  }
}

const driftOf = (drifts: readonly DriftSpec[]): DriftSpec => ({
  density: SPARSE.loners,
  loners: drifts.length > 0 ? drifts.flatMap(({ loners }) => loners) : ['hulk', 'pod'],
  chance: SPARSE.groups,
  groups: drifts.length > 0 ? [...new Set(drifts.flatMap(({ groups }) => groups))] : ['graveyard'],
  sights: [],
})

const thinOut = (field: FieldSpec): FieldSpec => ({ ...field, axis: UP, thickness: 420, density: SPARSE.rocks, mountains: SPARSE.mountains, pockets: 0.04, richness: 0.5 })
