import { type Hardpoint, PLAIN, type ShipSpec } from './config.ts'
import { strike } from './flotsam/breaking.ts'
import { isFlotsam } from './flotsam/index.ts'
import {
  add,
  addScaled,
  angleBetween,
  clamp,
  cross,
  distance,
  dot,
  isWithin,
  lengthOf,
  normalize,
  quatFromRotationVector,
  rotate,
  scale,
  segmentSphereEntry,
  sub,
  type Vec3,
  vec3,
} from './math.ts'
import { isSealed } from './mounts.ts'
import { randomDirection } from './random.ts'
import { isRock, wearDown } from './rocks.ts'
import { closestSphere, isPresent, specOf, spheresOf } from './ships.ts'
import { areHostile, canHurt, shooterOf } from './sides.ts'
import { entryInto, type Solid } from './solids.ts'
import { handlingOf } from './tactics.ts'
import { aimOf, eyeOf, findShip, leadPoint, localToWorld, pickTarget, secondsToMeet, updateLock } from './targeting.ts'
import type { Flotsam, PilotInput, ProjectileState, Rock, ShipState, World, WorldEvent } from './types.ts'

/** How much of the reach of their turrets the gunners of others are off, as a share of it. */
const TREMBLE = 0.08

/** All guns of a ship hit the same point. Without anything to aim at, it is this far away. */
const DEFAULT_CONVERGENCE = 700
/** It is never closer than this, or the guns would squint. */
const MIN_CONVERGENCE = 60
/** How far below its own horizon a turret can shoot, and how close to whatever stands in its way. Both are cosines. */
const TURRET_DIP = -0.2
const TURRET_BLIND = 0.7
/** Shots register slightly outside the hull. Exact hitboxes feel unfair at this speed. */
const HIT_GENEROSITY = 1.25
/** Shells also go off beside a ship, as long as it is within this share of their blast. */
const FUSE = 0.3
/** What is left of the damage for those the shell did not hit itself. */
const BLAST_SHARE = 0.6
/** Fighters take breaks and aim no better than a pilot can bear. Among themselves they would never come to an end. */
const DAMAGE_AMONG_COMPUTERS = 3

export function stepWeapons(
  world: World,
  ship: ShipState,
  spec: ShipSpec,
  input: PilotInput,
  solids: readonly Solid[],
  dt: number,
  events: WorldEvent[],
): void {
  ship.targetId = pickTarget(world, ship)
  const target = findShip(world, ship.targetId)

  ship.gunCooldown = Math.max(0, ship.gunCooldown - dt)
  if (input.fire && ship.gunCooldown === 0 && ship.energy >= spec.gun.energy) {
    fireGun(world, ship, spec, focusOf(world, ship, spec, target, input.aimAssist, solids), events)
  }

  if (!spec.missile) return
  updateLock(ship, target, spec.missile, dt)
  if (ship.missiles < spec.missile.capacity) {
    ship.missileReload -= dt
    if (ship.missileReload <= 0) {
      ship.missiles += 1
      ship.missileReload = spec.missile.reload
    }
  }
  // One press, one missile. Holding the trigger must not empty the rack.
  if (input.missile && !ship.missileTriggerHeld && ship.missiles > 0) {
    fireMissile(world, ship, spec, focusOf(world, ship, spec, target, 0, solids), ship.lock === 1 ? target : undefined, events)
  }
  ship.missileTriggerHeld = input.missile
}

/** Meters along a ray to the first thing on it. Nothing closer than `from` counts. */
function firstInSight(world: World, ship: ShipState, eye: Vec3, aim: Vec3, from: number, reach: number, solids: readonly Solid[]): number | null {
  const [start, end] = [addScaled(eye, aim, from), addScaled(eye, aim, from + reach)]
  let nearest: number | null = null
  const test = (entry: number | null): void => {
    // Whoever hides inside of a ring or behind a wreck does not want to shoot at it.
    if (entry !== null && entry > 0 && (nearest === null || entry < nearest)) nearest = entry
  }
  for (const other of world.ships) {
    if (other === ship || !isPresent(other)) continue
    for (const middle of spheresOf(other)) test(segmentSphereEntry(start, end, middle, specOf(other).radius))
  }
  for (const solid of solids) if (!solid.porous) test(entryInto(solid, start, end))
  return nearest === null ? null : from + nearest * reach
}

/** The point all guns are aimed at: whatever is under the crosshair, or the target if it is close enough to it. */
function focusOf(world: World, ship: ShipState, spec: ShipSpec, target: ShipState | undefined, aimAssist: number, solids: readonly Solid[]): Vec3 {
  const [eye, aim] = [eyeOf(ship), aimOf(ship)]
  const { speed, life } = spec.gun
  const lead = target && leadPoint(ship, target, speed)
  if (lead && angleBetween(aim, sub(lead, eye)) < aimAssist) return lead
  // The camera looks past its own ship.
  const abreast = dot(sub(ship.position, eye), aim)
  const seen = ship.sight && firstInSight(world, ship, eye, aim, abreast + spec.radius, speed * life, solids)
  const range = seen ?? (lead ? distance(lead, eye) : abreast + DEFAULT_CONVERGENCE)
  return addScaled(eye, aim, Math.max(range, abreast + MIN_CONVERGENCE))
}

/** Whether a turret can turn that far without shooting its own ship. */
function isClear(ship: ShipState, { up, blind }: Hardpoint, aim: Vec3): boolean {
  if (!up) return true
  return dot(rotate(ship.orientation, up), aim) > TURRET_DIP && !(blind && dot(rotate(ship.orientation, blind), aim) > TURRET_BLIND)
}

/** Guns take turns, except for those which cannot reach that far around. */
function nextHardpoint(ship: ShipState, { hardpoints }: ShipSpec, aim: Vec3): number {
  const ready = hardpoints.map((_, i) => i).filter((i) => isClear(ship, hardpoints[i], aim))
  const all = ready.length > 0 ? ready : hardpoints.map((_, i) => i)
  return all[ship.nextGun++ % all.length]
}

/** The end of the barrel. */
function muzzleOf(ship: ShipState, { position, size }: Hardpoint, focus: Vec3, reach: number): Vec3 {
  const mount = localToWorld(ship, position)
  return addScaled(mount, normalize(sub(focus, mount)), size * reach)
}

function fireGun(world: World, ship: ShipState, spec: ShipSpec, focus: Vec3, events: WorldEvent[]): void {
  const { gun } = spec
  // Turrets that aim by themselves would never miss, and nobody could enjoy that.
  const spread = gun.spread + (world.brains[ship.id] ? handlingOf(ship.kind).swivel * TREMBLE : 0)
  const hardpoint = nextHardpoint(ship, spec, normalize(sub(focus, ship.position)))
  const muzzle = muzzleOf(ship, spec.hardpoints[hardpoint], focus, gun.reach)
  // The crosshair keeps its promise no matter how fast the ship slides past the target.
  const seconds = secondsToMeet(sub(focus, muzzle), scale(ship.velocity, -1), gun.speed)
  const straight = normalize(sub(addScaled(focus, ship.velocity, -seconds), muzzle))
  for (let i = 0; i < gun.bolts; i++) {
    const direction = normalize(add(straight, scale(randomDirection(world), spread)))
    launch(world, ship, {
      ...gun,
      kind: 'bolt',
      gun: ship.fit?.gun ?? null,
      position: muzzle,
      velocity: add(ship.velocity, scale(direction, gun.speed)),
      targetId: gun.homing > 0 ? ship.targetId : null,
    })
  }
  ship.gunCooldown = gun.interval
  if (gun.energy > 0) {
    ship.energy = Math.max(0, ship.energy - gun.energy)
    ship.secondsSinceEnergyUse = 0
  }
  events.push({ type: 'gunFired', shipId: ship.id, gun: ship.fit?.gun ?? null, hardpoint, position: muzzle })
}

function fireMissile(
  world: World,
  ship: ShipState,
  spec: ShipSpec,
  focus: Vec3,
  target: ShipState | undefined,
  events: WorldEvent[],
): void {
  if (!spec.missile) return
  const start = localToWorld(ship, spec.launcher ?? vec3())
  const velocity = add(ship.velocity, scale(normalize(sub(focus, start)), spec.missile.speed * 0.4))
  const { life, damage, turnRate } = spec.missile
  launch(world, ship, { ...PLAIN, kind: 'missile', gun: null, position: start, velocity, life, damage, homing: turnRate, targetId: target?.id ?? null })
  if (ship.missiles === spec.missile.capacity) ship.missileReload = spec.missile.reload
  ship.missiles -= 1
  events.push({ type: 'missileFired', shipId: ship.id, position: start })
}

type Shot = Omit<ProjectileState, 'id' | 'team' | 'faction' | 'ownerId' | 'lastPosition' | 'dischargeIn'>

function launch(world: World, owner: ShipState, { kind, gun, position, velocity, life, damage, blast, piercing, homing, discharge, targetId }: Shot): void {
  world.projectiles.push({
    id: world.nextId++,
    kind,
    gun,
    team: owner.team,
    faction: owner.faction,
    ownerId: owner.id,
    position,
    lastPosition: position,
    velocity,
    life,
    damage,
    blast,
    piercing,
    homing,
    discharge,
    dischargeIn: 0,
    targetId,
  })
}

/** Missiles leave the rack slowly and speed up on their way, bolts are as fast as they will ever be. */
function speedAfter(world: World, shot: ProjectileState, dt: number): number {
  const speed = lengthOf(shot.velocity)
  if (shot.kind === 'bolt') return speed
  const owner = world.ships.find((ship) => ship.id === shot.ownerId)
  const top = (owner && specOf(owner).missile?.speed) ?? speed
  return Math.min(top, speed + top * 1.2 * dt)
}

/** Turns a shot towards its target by a limited angle per step. */
function steer(world: World, shot: ProjectileState, dt: number): void {
  const speed = speedAfter(world, shot, dt)
  let heading = normalize(shot.velocity)
  const target = findShip(world, shot.targetId)
  if (target) {
    const seconds = distance(target.position, shot.position) / speed
    const wanted = normalize(sub(addScaled(target.position, target.velocity, seconds * 0.8), shot.position))
    const angle = angleBetween(heading, wanted)
    const axis = cross(heading, wanted)
    if (angle > 1e-4 && lengthOf(axis) > 1e-6) {
      const step = Math.min(angle, shot.homing * dt)
      heading = rotate(quatFromRotationVector(scale(normalize(axis), step)), heading)
    }
  }
  shot.velocity = scale(heading, speed)
}

/** Everybody an explosion or a bolt of lightning looks for. Innocent bystanders are spared, only a direct hit can be an accident. */
function victimsOf(world: World, shot: ProjectileState): ShipState[] {
  const owner = world.ships.find((ship) => ship.id === shot.ownerId)
  const side = shooterOf(shot, owner?.wanted)
  return world.ships.filter((ship) => isPresent(ship) && areHostile(side, ship) && !isSealed(world, ship))
}

/** Lightning jumps out of the shot to every enemy it passes. */
function dischargeAround(world: World, shot: ProjectileState, dt: number, events: WorldEvent[]): void {
  if (!shot.discharge) return
  shot.dischargeIn -= dt
  if (shot.dischargeIn > 0) return
  const { range, damage, interval } = shot.discharge
  shot.dischargeIn += interval
  for (const ship of victimsOf(world, shot)) {
    const { radius } = specOf(ship)
    const middle = closestSphere(ship, shot.position)
    if (distance(middle, shot.position) - radius > range) continue
    const point = addScaled(middle, normalize(sub(shot.position, middle)), radius)
    events.push({ type: 'discharged', position: shot.position, to: point })
    damageShip(ship, damage, point, shot.ownerId, events)
  }
}

export function stepProjectiles(world: World, solids: readonly Solid[], dt: number, events: WorldEvent[]): void {
  for (const shot of world.projectiles) {
    if (shot.homing > 0) steer(world, shot, dt)
    shot.lastPosition = shot.position
    shot.position = addScaled(shot.position, shot.velocity, dt)
    shot.life -= dt
    dischargeAround(world, shot, dt, events)
    resolveImpact(world, shot, solids, events)
  }
  world.projectiles = world.projectiles.filter((shot) => shot.life > 0)
}

/** Shots cover several meters per step, so the whole path is tested instead of the end point. */
function resolveImpact(world: World, shot: ProjectileState, solids: readonly Solid[], events: WorldEvent[]): void {
  let nearest = Infinity
  let struck: ShipState | null = null
  let obstacle: Solid | null = null
  const way = distance(shot.lastPosition, shot.position)
  for (const ship of world.ships) {
    if (!isPresent(ship) || !canHurt(shot, ship)) continue
    const { radius, stretch } = specOf(ship)
    const reach = radius * HIT_GENEROSITY + shot.blast * FUSE
    if (!isWithin(ship.position, shot.position, reach + stretch + way)) continue
    for (const middle of spheresOf(ship)) {
      const entry = segmentSphereEntry(shot.lastPosition, shot.position, middle, reach)
      if (entry === null || entry >= nearest) continue
      nearest = entry
      struck = ship
    }
  }
  for (const solid of solids) {
    if (solid.porous || !isWithin(solid.position, shot.position, solid.radius + way)) continue
    const entry = entryInto(solid, shot.lastPosition, shot.position)
    if (entry === null || entry >= nearest) continue
    // Turrets shoot from inside the spheres that stand for their own hull.
    if (entry === 0 && shot.team !== 'player') continue
    nearest = entry
    struck = null
    obstacle = solid
  }
  if (nearest === Infinity) return

  const point = addScaled(shot.lastPosition, sub(shot.position, shot.lastPosition), nearest)
  shot.life = 0
  if (shot.kind === 'missile') events.push({ type: 'missileExploded', position: point })
  if (struck && isSealed(world, struck)) events.push({ type: 'deflected', shipId: struck.id, attackerId: shot.ownerId, position: point })
  else if (struck) damageShip(struck, shot.damage * (shot.team === 'player' || struck.team === 'player' ? 1 : DAMAGE_AMONG_COMPUTERS), point, shot.ownerId, events, shot.piercing)
  else if (obstacle && isRock(obstacle)) hitRock(world, shot, obstacle, point, events)
  else if (obstacle && isFlotsam(obstacle)) hitFlotsam(world, shot, obstacle, point, events)
  else events.push({ type: 'hullHit', position: point })
  if (shot.blast > 0) spreadBlast(world, shot, point, struck ?? obstacle, events)
}

/** Only pilots are after what is inside of rocks. Everybody else would clear the whole field during a fight. */
function hitRock(world: World, shot: ProjectileState, rock: Rock, point: Vec3, events: WorldEvent[]): void {
  events.push({ type: 'rockHit', position: point })
  if (world.pilots[shot.ownerId]) wearDown(world, rock, shot.damage, shot.ownerId, events)
}

function hitFlotsam(world: World, shot: ProjectileState, flotsam: Flotsam, point: Vec3, events: WorldEvent[]): void {
  events.push({ type: 'flotsamHit', flotsam, position: point })
  if (world.pilots[shot.ownerId]) strike(world, flotsam, shot.damage, shot.ownerId, events)
}

/** Everything close to the explosion gets a part of it, less the farther away it is. */
function spreadBlast(world: World, shot: ProjectileState, center: Vec3, struck: ShipState | Solid | null, events: WorldEvent[]): void {
  events.push({ type: 'shellExploded', position: center, radius: shot.blast })
  if (world.pilots[shot.ownerId]) {
    const damageTo = (body: Solid): number => {
      const gap = Math.max(0, distance(body.position, center) - body.radius)
      return body === struck ? 0 : Math.max(0, shot.damage * BLAST_SHARE * (1 - gap / shot.blast))
    }
    for (const rock of world.rocks) if (damageTo(rock) > 0) wearDown(world, rock, damageTo(rock), shot.ownerId, events)
    for (const one of world.flotsam) if (damageTo(one) > 0) strike(world, one, damageTo(one), shot.ownerId, events)
  }
  for (const ship of victimsOf(world, shot)) {
    if (ship === struck) continue
    const { radius } = specOf(ship)
    const middle = closestSphere(ship, center)
    const gap = Math.max(0, distance(middle, center) - radius)
    if (gap >= shot.blast) continue
    const side = addScaled(middle, normalize(sub(center, middle)), radius)
    damageShip(ship, shot.damage * BLAST_SHARE * (1 - gap / shot.blast), side, shot.ownerId, events)
  }
}

export function damageShip(
  ship: ShipState,
  damage: number,
  position: Vec3,
  attackerId: number | null,
  events: WorldEvent[],
  piercing = 0,
): void {
  if (!ship.alive) return
  const hadShield = ship.shield > 0
  const absorbed = Math.min(ship.shield, damage * (1 - piercing))
  ship.shield -= absorbed
  ship.hull = clamp(ship.hull - (damage - absorbed), 0, Infinity)
  ship.secondsSinceDamage = 0
  events.push({ type: 'shipHit', shipId: ship.id, attackerId, position, onShield: hadShield, damage })
  if (hadShield && ship.shield === 0) events.push({ type: 'shieldDown', shipId: ship.id })
  if (ship.hull > 0) return

  ship.alive = false
  events.push({
    type: 'shipDestroyed',
    shipId: ship.id,
    kind: ship.kind,
    team: ship.team,
    faction: ship.faction,
    level: ship.level,
    attackerId,
    position: ship.position,
    velocity: ship.velocity,
  })
}
