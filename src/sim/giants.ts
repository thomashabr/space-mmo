import { PLACES } from './atlas.ts'
import { PATROL } from './config.ts'
import { idleInput } from './flight.ts'
import { GIANTS } from './giant-specs.ts'
import {
  add,
  addScaled,
  cross,
  distance,
  dot,
  FORWARD,
  lengthOf,
  lookRotation,
  multiplyQuat,
  normalize,
  normalizeQuat,
  quatFromRotationVector,
  rotate,
  scale,
  sub,
  UP,
  type Vec3,
  vec3,
} from './math.ts'
import { isCover, isHeart, isSealed, partsOf, turnGun } from './mounts.ts'
import { random, randomBetween, randomDirection } from './random.ts'
import { addShip, specOf } from './ships.ts'
import { addSquad } from './squads.ts'
import { leadPoint, nearestEnemy, nearestPlayer } from './targeting.ts'
import type { Faction, GiantKind, GiantPartKind, GiantState, PilotInput, ShipState, World, WorldEvent } from './types.ts'

const FIRST_LAUNCH_SECONDS = 9
const NEXT_LAUNCH_SECONDS = 26
/** A giant never sends out more fighters than this at once. */
const MAX_FIGHTERS = 4
const TURRET_RANGE = 1500
const BURST_SECONDS = 1
const PAUSE_SECONDS = 1.5
/** A flagship on the run gathers speed for a moment and is gone. */
const ESCAPE = { seconds: 2.4, run: 24_000 }

interface NewGiant {
  kind: GiantKind
  position: Vec3
  heading: Vec3
  level: number
  /** Pirates do not fight for anybody but themselves. */
  faction?: Faction | null
}

export function addGiant(world: World, { kind, position, heading, level, faction = null }: NewGiant): GiantState {
  const { speed, hangar, parts, guns, covers, heart } = GIANTS[kind]
  const orientation = lookRotation(heading)
  const giant: GiantState = {
    id: world.nextId++,
    kind,
    faction,
    position,
    lastPosition: position,
    orientation,
    lastOrientation: orientation,
    velocity: scale(normalize(heading), speed),
    // Whoever comes to a battle has already seen the enemy.
    phase: faction ? 'fight' : 'calm',
    age: 0,
    hangar: hangar.total,
    launchIn: FIRST_LAUNCH_SECONDS,
    killerId: null,
  }
  world.giants.push(giant)
  const bolt = (part: GiantPartKind, offset: Vec3, up: Vec3) =>
    addShip(world, {
      kind: part,
      team: faction ? 'navy' : 'pirate',
      faction,
      level,
      position: add(position, rotate(orientation, offset)),
      heading,
      mount: { giantId: giant.id, offset, up },
    })
  for (const { offset, up } of guns) bolt(parts.gun, offset, up)
  for (const offset of covers) bolt(parts.cover, offset, UP)
  bolt(parts.heart, heart, UP)
  return giant
}

/** A giant of the pirates starts at the point of its round closest to arriving ships and shows them its side. */
export function addGiantAround(world: World, kind: GiantKind, around: Vec3): GiantState {
  const { danger, arrival } = PLACES[world.place]
  const outward = normalize(vec3(arrival.position.x - around.x, 0, arrival.position.z - around.z))
  return addGiant(world, { kind, position: addScaled(around, outward, GIANTS[kind].orbit), heading: cross(UP, outward), level: danger })
}

/** Follows the nearest enemy above its deck and fires in bursts. */
export function thinkTurret(world: World, turret: ShipState, dt: number): PilotInput {
  const input = idleInput()
  const giant = world.giants.find(({ id }) => id === turret.mount?.giantId)
  if (!giant || !turret.mount) return input
  const up = rotate(giant.orientation, turret.mount.up)
  const enemy = giant.phase === 'fight' ? nearestEnemy(world, turret) : undefined
  const spec = specOf(turret)
  let aim = normalize(cross(up, rotate(giant.orientation, vec3(1, 0, 0))))
  let armed = false
  if (enemy) {
    const lead = sub(leadPoint(turret, enemy, spec.gun.speed), turret.position)
    if (dot(normalize(lead), up) > -0.08) {
      aim = normalize(lead)
      armed = lengthOf(lead) < TURRET_RANGE
    }
  }
  const away = turnGun(turret, aim, up, dt)
  // Neighbours fire one after another, which leaves gaps to fly through.
  const beat = (world.time + turret.id * 0.7) % (BURST_SECONDS + PAUSE_SECONDS)
  input.fire = armed && away < 0.06 && beat < BURST_SECONDS
  return input
}

export function stepGiants(world: World, dt: number, events: WorldEvent[]): void {
  for (const giant of world.giants) {
    giant.age += dt
    move(giant, dt)
    if (giant.phase === 'calm') watch(world, giant, events)
    else if (giant.phase === 'fight') fight(world, giant, dt, events)
    else if (giant.phase === 'dying') fallApart(world, giant, dt, events)
    else if (giant.age >= ESCAPE.seconds) for (const part of partsOf(world, giant.id)) part.alive = false
  }
  world.giants = world.giants.filter(({ phase, age, kind }) => !(phase === 'dying' && age >= GIANTS[kind].dying) && !(phase === 'leaving' && age >= ESCAPE.seconds))
}

/** Slow and stately, around the place it guards. */
function move(giant: GiantState, dt: number): void {
  const { speed, orbit } = GIANTS[giant.kind]
  giant.lastPosition = giant.position
  giant.lastOrientation = giant.orientation
  if (giant.phase === 'leaving') giant.velocity = scale(rotate(giant.orientation, FORWARD), ((ESCAPE.run * 5) / ESCAPE.seconds) * (giant.age / ESCAPE.seconds) ** 4)
  // Whatever holds its position keeps its spheres as well, see `solidsOf`.
  else if (speed === 0 && giant.phase !== 'dying') return
  else {
    // The hull starts to roll once nobody holds it any more.
    const roll = giant.phase === 'dying' ? 0.05 : 0
    const turn = quatFromRotationVector(vec3(0, (speed / orbit) * dt, roll * dt))
    giant.orientation = normalizeQuat(multiplyQuat(giant.orientation, turn))
    giant.velocity = scale(rotate(giant.orientation, FORWARD), speed)
  }
  giant.position = addScaled(giant.position, giant.velocity, dt)
}

const switchPhase = (giant: GiantState, phase: GiantState['phase']): void => {
  giant.phase = phase
  giant.age = 0
}

/** Jumps to safety, straight ahead and through whatever is in the way. */
export function escape(giant: GiantState, events: WorldEvent[]): void {
  switchPhase(giant, 'leaving')
  events.push({ type: 'giantLeft', giantId: giant.id, kind: giant.kind, position: giant.position, course: rotate(giant.orientation, FORWARD) })
}

function watch(world: World, giant: GiantState, events: WorldEvent[]): void {
  const seen = nearestPlayer(world, giant.position)
  const near = seen !== undefined && distance(seen.position, giant.position) < PATROL.sight + GIANTS[giant.kind].reach
  const wounded = partsOf(world, giant.id).some((part) => part.secondsSinceDamage < 1)
  if (!near && !wounded) return
  switchPhase(giant, 'fight')
  events.push({ type: 'giantAlerted', giantId: giant.id, kind: giant.kind })
}

function fight(world: World, giant: GiantState, dt: number, events: WorldEvent[]): void {
  if (!partsOf(world, giant.id).find(isHeart)?.alive) {
    switchPhase(giant, 'dying')
    return
  }
  giant.launchIn -= dt
  if (giant.launchIn > 0 || giant.hangar === 0 || !nearestPlayer(world, giant.position)) return
  const { exit, crew } = GIANTS[giant.kind].hangar
  const fighters = world.ships.filter((ship) => ship.team === 'pirate' && ship.alive && !ship.mount).length
  if (fighters + crew.length > MAX_FIGHTERS) return
  giant.launchIn = NEXT_LAUNCH_SECONDS
  giant.hangar = Math.max(0, giant.hangar - crew.length)
  const gate = add(giant.position, rotate(giant.orientation, exit))
  addSquad(world, { crew, post: gate, guard: null, alerted: true }, events)
}

/** Explosions run along the hull, then it breaks for good. */
function fallApart(world: World, giant: GiantState, dt: number, events: WorldEvent[]): void {
  const { hull, dying } = GIANTS[giant.kind]
  const rush = giant.age / dying
  if (random(world) < dt * (2 + rush * 9)) {
    const { position, radius } = hull[Math.floor(random(world) * hull.length)]
    const point = add(giant.position, rotate(giant.orientation, addScaled(position, randomDirection(world), radius)))
    events.push({ type: 'giantCracked', giantId: giant.id, position: point, size: randomBetween(world, 0.5, 1) * radius })
  }
  if (giant.age < dying) return
  for (const part of partsOf(world, giant.id)) part.alive = false
  events.push({
    type: 'giantDestroyed',
    giantId: giant.id,
    kind: giant.kind,
    faction: giant.faction,
    attackerId: giant.killerId,
    position: giant.position,
    orientation: giant.orientation,
    velocity: giant.velocity,
  })
}

/** Remembers who broke the heart and tells when it lies open. Call with everything that happened in the step. */
export function followGiants(world: World, events: WorldEvent[]): void {
  const losses = events.filter((event) => event.type === 'shipDestroyed')
  for (const event of losses) {
    const part = world.ships.find(({ id }) => id === event.shipId)
    const giant = world.giants.find(({ id }) => id === part?.mount?.giantId)
    if (!part || !giant) continue
    if (isHeart(part)) giant.killerId = event.attackerId
    if (!isCover(part)) continue
    const heart = partsOf(world, giant.id).find(isHeart)
    if (heart?.alive && !isSealed(world, heart)) events.push({ type: 'heartExposed', giantId: giant.id, position: heart.position })
  }
}
