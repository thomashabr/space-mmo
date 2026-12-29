import { type Color, Group, LOD, MathUtils, Quaternion, Vector3 } from 'three'
import { SYSTEM_IDS } from '../../sim/atlas.ts'
import { WARP } from '../../sim/config.ts'
import { bankAngle, speedOf } from '../../sim/flight.ts'
import { clamp } from '../../sim/math.ts'
import { specOf } from '../../sim/ships.ts'
import { aimOf } from '../../sim/targeting.ts'
import type { ShipState, Warp } from '../../sim/types.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import type { Trail, Trails } from '../effects/trails.ts'
import { LIGHT } from '../palette.ts'
import { copyVec, placeBetween, turnBetween } from '../pose.ts'
import { lightOf } from './allegiance.ts'
import { createPartMesh, EngineView } from './engine-view.ts'
import type { ShipPart, ShipParts } from './ship-parts.ts'
import type { Shipyard } from './shipyard.ts'
import { TurretView } from './turret-view.ts'
import { WingView } from './wing-view.ts'

const bankTurn = new Quaternion()
const unturned = new Quaternion()
const FORWARD_AXIS = new Vector3(0, 0, 1)
const SIDE_AXIS = new Vector3(1, 0, 0)
/** Radians by which a hull rears up or bows for every m/s² of its engines, and how far at most. */
const DIP = { share: 0.0011, most: 0.16 }

/** Hulls smear in the first and the last moment of a warp. */
const SMEAR = 7
/** Lamps flash this often per second, each of them for a part of its turn. */
const FLASHES = 0.55
const FLASH_SHARE = 0.16

/** One ship on screen. Reads its state, never changes it. */
export class ShipView {
  readonly root = new Group()
  /** Smoothed heading without the cosmetic lean. Cameras hold on to this one. */
  readonly heading = new Quaternion()
  bank = 0
  /** The nose goes up when the engines push and down when the ship brakes. */
  private dip = 0
  private pace = 0
  /** Pose for display, for example on the hangar turntable. `amount` 0 is normal flight, `effort` runs the engines. */
  readonly showcase = { turn: new Quaternion(), amount: 0, effort: 0 }
  private readonly shipyard: Shipyard
  private readonly trailsInSight: Trails
  /** Decides about the colors of a trader. */
  private readonly owner: number
  private hull = new Group()
  private fit: ShipState['fit'] = null
  private isFoe = false
  private parts: ShipParts | null = null
  private engines: EngineView[] = []
  private turrets: TurretView[] = []
  private wings: WingView[] = []
  private trails: Trail[] = []
  private power = 0
  private time = Math.random() * 10
  private readonly point = new Vector3()

  constructor(shipyard: Shipyard, trails: Trails, owner = 0) {
    this.shipyard = shipyard
    this.trailsInSight = trails
    this.owner = owner
  }

  /** Where the engines are bolted on, in the axes of the ship. */
  get joints(): readonly Vector3[] {
    return this.parts?.engines.map(({ joint }) => joint) ?? []
  }

  /** Paint on the pieces that will remain of it. */
  get coat(): readonly Color[] {
    return this.parts?.coat ?? []
  }

  /** Builds the picture, or rebuilds it after a visit to the workshop. */
  private assemble(state: ShipState, isFoe: boolean): void {
    this.dismantle()
    const parts = this.shipyard.build({ kind: state.kind, fit: state.fit, owner: state.clan ? SYSTEM_IDS.indexOf(state.clan) : this.owner, maker: state.faction, isFoe })
    const shaded = state.team === 'player'
    this.fit = state.fit
    this.isFoe = isFoe
    this.parts = parts
    this.hull = createBody(parts, shaded)
    this.engines = parts.engines.map((engine) => new EngineView(engine, shaded))
    this.wings = (parts.wings ?? []).map((wing) => new WingView(wing))
    this.turrets = (parts.turrets ?? []).map((turret) => new TurretView(turret, shaded))
    for (const { group } of [...this.engines, ...this.wings, ...this.turrets]) this.hull.add(group)
    this.trails = parts.trails.map((trail) => this.trailsInSight.create(trail.style))
    this.root.add(this.hull)
  }

  private dismantle(): void {
    this.hull.removeFromParent()
    for (const trail of this.trails) trail.released = true
    for (const engine of this.engines) engine.dispose()
  }

  update(state: ShipState, isFoe: boolean, alpha: number, dt: number, sprites: SpriteBatch): void {
    if (!this.parts || state.fit !== this.fit || isFoe !== this.isFoe) this.assemble(state, isFoe)
    const { root, heading, showcase } = this
    placeBetween(root.position, state, alpha)
    turnBetween(heading, state, alpha)
    // Parts of a giant are bolted on, they do not lean into turns.
    if (!state.mount) this.lean(state, dt)
    root.quaternion.copy(heading).multiply(bankTurn.setFromAxisAngle(FORWARD_AXIS, this.bank)).multiply(bankTurn.setFromAxisAngle(SIDE_AXIS, this.dip))
    if (showcase.amount > 0) root.quaternion.slerp(showcase.turn, showcase.amount)
    // Somebody who has not set out yet is nowhere to be seen.
    root.visible = state.alive && (state.warp?.age ?? 0) >= 0
    root.scale.z = state.warp ? 1 + SMEAR * rushOf(state.warp) : 1
    for (const wing of this.wings) wing.update(speedOf(state) / specOf(state).maxSpeed, dt)
    if (this.turrets.length > 0) this.aimTurrets(state, dt)
    if (state.alive && this.engines.length > 0) {
      this.power = MathUtils.damp(this.power, this.effortOf(state), 7, dt)
      for (const engine of this.engines) engine.steer(state, dt)
    }
    root.updateMatrixWorld()
    if (!root.visible) return
    for (const engine of this.engines) engine.burn(this.power, dt, sprites)
    this.flashBeacons(state, dt, sprites)
    if (state.warp) this.drawRush(state, state.warp, sprites)
    else this.drawTrails(state, dt)
  }

  private lean(state: ShipState, dt: number): void {
    this.bank = bankAngle(state, specOf(state), this.bank, dt)
    if (state.team === 'player' || dt === 0) return
    const pace = speedOf(state)
    const push = clamp(((pace - this.pace) / dt) * DIP.share, -DIP.most, DIP.most)
    this.pace = pace
    this.dip = MathUtils.damp(this.dip, push, 3.5, dt)
  }

  private effortOf(state: ShipState): number {
    if (this.showcase.effort > 0) return this.showcase.effort
    if (state.boosting || state.warp || state.jump?.phase === 'under way') return 1
    return clamp(speedOf(state) / specOf(state).maxSpeed, 0, 1) * 0.42
  }

  /** Turrets look where the pilot looks. On display they rest. */
  private aimTurrets(state: ShipState, dt: number): void {
    if (this.showcase.amount > 0) this.point.copy(FORWARD_AXIS).negate()
    else copyVec(this.point, aimOf(state)).applyQuaternion(unturned.copy(this.root.quaternion).invert())
    for (const turret of this.turrets) turret.point(this.point, dt)
  }

  /** A gun has just fired. */
  kick(hardpoint: number): void {
    this.turrets[hardpoint]?.kick()
  }

  private flashBeacons(state: ShipState, dt: number, sprites: SpriteBatch): void {
    this.time += dt
    const { beacons = [] } = this.parts ?? {}
    beacons.forEach((beacon, i) => {
      const beat = (this.time * FLASHES + i / beacons.length) % 1
      if (beat > FLASH_SHARE) return
      this.point.copy(beacon).applyMatrix4(this.root.matrixWorld)
      sprites.glow(this.point, 1.4 + specOf(state).radius * 0.22, LIGHT.friend, 1.9 * (1 - beat / FLASH_SHARE))
    })
  }

  /** A line of light over the way the ship has just rushed through. */
  private drawRush(state: ShipState, warp: Warp, sprites: SpriteBatch): void {
    const nose = this.point.copy(FORWARD_AXIS).applyQuaternion(this.heading).negate()
    const { radius } = specOf(state)
    const length = WARP.run * 0.5 * rushOf(warp)
    if (length < radius) return
    const middle = this.root.position.clone().addScaledVector(nose, -length / 2)
    sprites.streak(middle, nose, length, radius * 0.7, lightOf(this.isFoe), 1.5)
  }

  private drawTrails(state: ShipState, dt: number): void {
    const pace = clamp((speedOf(state) / specOf(state).maxSpeed) * 1.6, 0, 1)
    const turning = MathUtils.smoothstep(Math.hypot(state.angularVelocity.x, state.angularVelocity.y), 0.35, 1.2) * pace
    this.parts?.trails.forEach(({ position, steady, wing }, i) => {
      const carrier = wing === undefined ? this.root : this.wings[wing].group
      this.point.copy(position).applyMatrix4(carrier.matrixWorld)
      const strength = Math.max(steady * pace, turning * 0.8, state.boosting ? 1 : 0)
      this.trails[i].extend(this.point, strength, dt)
    })
  }

  /** Ribbons would otherwise stretch from one place to another. */
  cutTrails(): void {
    for (const trail of this.trails) trail.clear()
  }

  dispose(): void {
    this.dismantle()
    this.root.removeFromParent()
  }
}

const groupOf = (parts: readonly ShipPart[], shaded: boolean): Group => new Group().add(...parts.map((part) => createPartMesh(part, shaded)))

/** A hull, with simpler ones that take its place further away. */
function createBody({ parts, far = [] }: ShipParts, shaded: boolean): Group {
  const near = groupOf(parts, shaded)
  if (far.length === 0) return near
  const body = new LOD().addLevel(near)
  for (const { from, parts: few } of far) body.addLevel(groupOf(few, shaded), from, 0.06)
  return new Group().add(body)
}

/** 0 for a ship in normal flight, 1 at the far end of its warp. */
function rushOf({ way, age }: Warp): number {
  const share = way === 'in' ? 1 - age / WARP.inSeconds : age / WARP.outSeconds
  return clamp(share, 0, 1) ** 3
}
