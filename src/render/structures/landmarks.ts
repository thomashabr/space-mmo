import { Group, type Object3D, Vector3 } from 'three'
import { PLACE_IDS, PLACES } from '../../sim/atlas.ts'
import { DOCKS } from '../../sim/lanes.ts'
import { lookRotation } from '../../sim/math.ts'
import { PIERS } from '../../sim/solids.ts'
import type { PlaceId } from '../../sim/types.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import { LIGHT } from '../palette.ts'
import { copyQuat, copyVec } from '../pose.ts'
import { GateView } from './gate-view.ts'
import { createSectionBody } from './giant-view.ts'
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
}

/** Stations, gates and wrecks. They stay where they are, so they are built once and shown at their place. */
export class Landmarks {
  readonly group = new Group()
  private readonly places = new Map<PlaceId, Crowd>()
  private time = 0

  constructor(structures: Structures) {
    for (const id of PLACE_IDS) {
      if (PLACES[id].landmarks.length === 0) continue
      const crowd = gather(id, structures)
      this.places.set(id, crowd)
      this.group.add(crowd.group)
    }
  }

  /** `gate` 0 is a ruin, 1 an open gate. */
  update(place: PlaceId, gate: number, dt: number, sprites: SpriteBatch): void {
    this.time += dt
    for (const [id, { group }] of this.places) group.visible = id === place
    const here = this.places.get(place)
    if (!here) return
    for (const view of here.gates) view.update(gate, dt)
    for (const station of here.stations) this.blink(station, sprites)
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
function gather(place: PlaceId, { station, wreck, gate: shape }: Structures): Crowd {
  const crowd: Crowd = { group: new Group(), gates: [], stations: [] }
  crowd.group.visible = false
  for (const { kind, position, heading } of PLACES[place].landmarks) {
    let body: Object3D
    if (kind === 'gate') {
      const gate = new GateView(shape)
      crowd.gates.push(gate)
      body = gate.group
    } else {
      body = createSectionBody(kind === 'station' ? station : wreck)
      if (kind === 'station') crowd.stations.push(body)
    }
    copyVec(body.position, position)
    copyQuat(body.quaternion, lookRotation(heading))
    crowd.group.add(body)
  }
  return crowd
}
