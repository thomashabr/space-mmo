import type { Vector3 } from 'three'
import type { HullId, MountedKind, ShipKind } from '../../../sim/types.ts'
import { SYSTEM_IDS } from '../../../sim/atlas.ts'
import type { LargeCoat } from '../../structures/coats.ts'
import type { HullModel } from '../hulls/fittings.ts'
import { buildAnvil } from './anvil.ts'
import { buildCleaver } from './cleaver.ts'
import { CLAN_COATS, COLLECTORS, FREIGHTERS, MARA, PATROL, VELA } from './coats.ts'
import { buildCondor } from './condor.ts'
import { buildKestrel, KESTREL_BEACONS } from './kestrel.ts'
import { buildLancet } from './lancet.ts'
import { buildMagpie, MAGPIE_BEACONS } from './magpie.ts'
import { buildPelican, PELICAN_BEACONS } from './pelican.ts'
import { buildSpinnaker } from './spinnaker.ts'
import { buildVulture } from './vulture.ts'

/** Every ship that flies on its own and is not for sale. */
export type FleetKind = Exclude<ShipKind, HullId | MountedKind | 'phoenix' | 'ember'>

export interface Design {
  build: () => HullModel
  /** One for each owner, who take turns. */
  coats: readonly LargeCoat[]
  /** Lamps that flash one after another, so that nobody runs into the ship in the dark. */
  beacons?: Vector3[]
}

const CLANS = SYSTEM_IDS.map((id) => CLAN_COATS[id])

export const DESIGNS: Record<FleetKind, Design> = {
  vulture: { build: buildVulture, coats: CLANS },
  condor: { build: buildCondor, coats: CLANS },
  kestrel: { build: buildKestrel, coats: [PATROL], beacons: KESTREL_BEACONS },
  pelican: { build: buildPelican, coats: FREIGHTERS, beacons: PELICAN_BEACONS },
  magpie: { build: buildMagpie, coats: COLLECTORS, beacons: MAGPIE_BEACONS },
  lancet: { build: buildLancet, coats: [VELA] },
  spinnaker: { build: buildSpinnaker, coats: [VELA] },
  cleaver: { build: buildCleaver, coats: [MARA] },
  anvil: { build: buildAnvil, coats: [MARA] },
}
