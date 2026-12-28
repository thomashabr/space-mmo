import { Group, MathUtils, Mesh, Vector3 } from 'three'
import { specOf } from '../../sim/ships.ts'
import type { ShipState } from '../../sim/types.ts'
import { Plume } from '../effects/plume.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import type { EngineParts, ShipPart } from './ship-parts.ts'

/** How quickly a nozzle answers the stick. */
const RESPONSE = 14

export function createPartMesh({ geometry, material, solid, order }: ShipPart, shaded: boolean): Mesh {
  const mesh = new Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = shaded && solid
  mesh.renderOrder = order
  return mesh
}

/** The moving end of one engine with its flames. */
export class EngineView {
  readonly group = new Group()
  private readonly engine: EngineParts
  private readonly plumes: Plume[]
  private readonly point = new Vector3()

  constructor(engine: EngineParts, shaded: boolean) {
    this.engine = engine
    this.plumes = engine.mouths.map(({ position, radius }) => new Plume(position, radius, engine.flame))
    this.group.position.copy(engine.joint)
    this.group.scale.setScalar(engine.scale)
    this.group.add(...engine.parts.map((part) => createPartMesh(part, shaded)), ...this.plumes.map(({ mesh }) => mesh))
  }

  /** Pushes the tail of the ship to the opposite side of where its nose is turning. */
  steer(state: ShipState, dt: number): void {
    const { swing, joint } = this.engine
    if (swing === 0) return
    const { pitchRate, yawRate, rollRate } = specOf(state)
    const { x, y, z } = state.angularVelocity
    const roll = (z / rollRate) * Math.sign(joint.x) * 0.6
    const { rotation } = this.group
    rotation.x = MathUtils.damp(rotation.x, MathUtils.clamp(roll - x / pitchRate, -1, 1) * swing, RESPONSE, dt)
    rotation.y = MathUtils.damp(rotation.y, MathUtils.clamp(-y / yawRate, -1, 1) * swing, RESPONSE, dt)
  }

  /** `power` runs from 0 for an idling engine to 1 for a full boost. Expects matrices of the ship to be up to date. */
  burn(power: number, dt: number, sprites: SpriteBatch): void {
    const { mouths, flame, scale } = this.engine
    this.plumes.forEach((plume, i) => {
      plume.update(power, dt)
      this.point.setFromMatrixPosition(plume.mesh.matrixWorld)
      sprites.glow(this.point, mouths[i].radius * scale * (2 + power * 2.6), flame.color, 0.12 + power * 0.42)
    })
  }

  dispose(): void {
    for (const plume of this.plumes) plume.dispose()
  }
}
