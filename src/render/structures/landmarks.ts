import { Group, type Object3D, Vector3 } from 'three'
import { PLACE_IDS, PLACES } from '../../sim/atlas.ts'
import { PIERS } from '../../sim/landmarks/station.ts'
import { DOCKS } from '../../sim/docks.ts'
import { lookRotation } from '../../sim/math.ts'
import type { LandmarkSpec } from '../../sim/systems/system.ts'
import type { PlaceId } from '../../sim/types.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import { Errands } from '../errands.ts'
import { LIGHT } from '../palette.ts'
import { copyQuat, copyVec } from '../pose.ts'
import type { Finishes } from '../ships/finish/finishes.ts'
import type { Stage } from '../stage.ts'
import { type CityQuality, CityView } from './city/index.ts'
import { type Colossus, isColossus, raiseColossus } from './colossi.ts'
import { GateView } from './gate-view.ts'
import { createSectionBody, groupOf } from './giant-view.ts'
import type { Structures } from './index.ts'
import { QUAY, TIPS } from './station.ts'

/** Lamps for pilots who come too close: both tips, the piers and the quays of the station. */
const BEACONS = [
  new Vector3(0, TIPS.top, 0),
  new Vector3(0, TIPS.bottom, 0),
  ...PIERS.angles.map((angle) => new Vector3(Math.cos(angle) * PIERS.to, PIERS.height + 9, Math.sin(angle) * PIERS.to)),
  ...DOCKS.map(({ angle, height }) => new Vector3(Math.cos(angle) * QUAY, height + 7.6, Math.sin(angle) * QUAY)),
]

const point = new Vector3()

interface Crowd {
  group: Group
  gates: GateView[]
  stations: Object3D[]
  city: CityView | null
}

/** Everything huge that stays where it is, so it is built once and shown at its place. */
export class Landmarks {
  readonly group = new Group()
  private readonly stage: Stage
  private readonly finishes: Finishes
  private readonly places = new Map<PlaceId, Crowd>()
  private readonly errands = new Errands()
  /** Those that somebody has already asked for. */
  private readonly colossi = new Set<Colossus>()
  private time = 0

  constructor(stage: Stage, structures: Structures, finishes: Finishes, city: CityQuality) {
    this.stage = stage
    this.finishes = finishes
    for (const id of PLACE_IDS) {
      if (PLACES[id].landmarks.length === 0) continue
      const crowd = gather(id, structures, () => new CityView(finishes, city))
      this.places.set(id, crowd)
      this.group.add(crowd.group)
    }
  }

  /** Somebody is on the way to another place, or already there. */
  prepare(place: PlaceId): void {
    for (const landmark of PLACES[place].landmarks) if (isColossus(landmark.kind)) this.raise(landmark.kind, landmark, place)
  }

  private raise(kind: Colossus, landmark: LandmarkSpec, place: PlaceId): void {
    if (this.colossi.has(kind)) return
    this.colossi.add(kind)
    const steps = raiseColossus(this.stage.renderer, this.finishes, kind)
    this.errands.add(() => {
      const { done, value: finished } = steps.next()
      if (done) void finished.then(async (parts) => {
        const body = groupOf(parts)
        await this.stage.prepare(body)
        settle(body, landmark)
        this.places.get(place)?.group.add(body)
      })
      return done === true
    })
  }

  /** Has to be called even while nothing is in sight. */
  work(): void {
    this.errands.work()
  }

  /** `gate` 0 is a ruin, 1 an open gate. */
  update(place: PlaceId, gate: number, dt: number, sprites: SpriteBatch): void {
    this.time += dt
    for (const [id, { group }] of this.places) group.visible = id === place
    const here = this.places.get(place)
    if (!here) return
    for (const view of here.gates) view.update(gate, dt)
    for (const station of here.stations) this.blink(station, sprites)
    here.city?.update(dt, this.stage.pixelsPerWidth, sprites)
  }

  private blink(station: Object3D, sprites: SpriteBatch): void {
    station.updateMatrixWorld()
    for (const [i, beacon] of BEACONS.entries()) {
      const beat = (this.time * 0.6 + i * 0.37) % 1
      if (beat < 0.2) sprites.glow(point.copy(beacon).applyMatrix4(station.matrixWorld), 13, LIGHT.friend, 2 * (1 - beat / 0.2))
    }
  }
}

/** Copies share their geometry, so another station costs next to nothing. */
function gather(place: PlaceId, { station, wreck, gate: shape }: Structures, buildCity: () => CityView): Crowd {
  const crowd: Crowd = { group: new Group(), gates: [], stations: [], city: null }
  crowd.group.visible = false
  for (const landmark of PLACES[place].landmarks) {
    const { kind } = landmark
    if (isColossus(kind)) continue
    let body: Object3D
    if (kind === 'gate') {
      const gate = new GateView(shape)
      crowd.gates.push(gate)
      body = gate.group
    } else if (kind === 'city') {
      crowd.city = buildCity()
      body = crowd.city.group
    } else {
      body = createSectionBody(kind === 'station' ? station : wreck)
      if (kind === 'station') crowd.stations.push(body)
    }
    settle(body, landmark)
    crowd.group.add(body)
  }
  return crowd
}

function settle(body: Object3D, { position, heading }: LandmarkSpec): void {
  copyVec(body.position, position)
  copyQuat(body.quaternion, lookRotation(heading))
}
