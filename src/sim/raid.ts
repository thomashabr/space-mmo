import { PLACES } from './atlas.ts'
import { NOVA, RAID } from './config.ts'
import { beatAt, bodyOf, eyeSpots, HEART, onBody, scatterShelters, shelterSpheres, type WingPose } from './firebird.ts'
import { idleInput } from './flight.ts'
import {
  addScaled,
  angleBetween,
  clamp,
  damp,
  dampVec,
  distance,
  dot,
  FORWARD,
  lengthOf,
  lookRotation,
  normalize,
  rotate,
  scale,
  slerp,
  sub,
  UP,
  type Vec3,
  vec3,
} from './math.ts'
import { turnGun } from './mounts.ts'
import { createBrain } from './fighters.ts'
import { random, randomBetween, randomDirection } from './random.ts'
import { addShip, isPresent, specOf } from './ships.ts'
import { createEgg } from './spoils.ts'
import { leadPoint, nearestPlayer } from './targeting.ts'
import type { MountedKind, PilotInput, RaidStage, RaidState, ShipState, Sphere, World, WorldEvent } from './types.ts'

// The raid on the Firebird, a machine in the shape of a bird that lives on the light of
// gates. First his burning feathers have to go, then his heart. After that he
// rises from the ashes and wants to be beaten once more.

/** Meters from his nest up to which he comes to meet his guests. */
const HOVER_REACH = 300
const HOVER_SPEED = 70
const TURN_RATE = 0.34
/** He looks up and down only so far. A bird that lies on its back would be a poor sight. */
const MAX_PITCH = 0.5
/** A shot passing this close wakes him up. */
const EARSHOT = 700

const EYE_RANGE = 1900
const EYE_BURST_SECONDS = 0.9
/** All living eyes take turns within this time, so he shoots faster at first and more often at the end. */
const EYE_ROUND_SECONDS = 4.2

/** Just before the flash he throws his wings open. */
const NOVA_FOLDED_SECONDS = NOVA.chargeSeconds - 0.25

const isFight = (stage: RaidStage): boolean => stage === 'feathers' || stage === 'heart' || stage === 'phoenix'
/** The great body is there. Later it lies in ashes. */
export const hasBody = (stage: RaidStage): boolean => stage !== 'ashes' && stage !== 'phoenix' && stage !== 'won'

export const poseOf = ({ wings }: Pick<RaidState, 'wings'>, time: number): WingPose => ({ spread: wings, beat: beatAt(time) * wings })
export const heartOf = (raid: Pick<RaidState, 'position' | 'orientation'>): Vec3 => onBody(raid, HEART)

export const pilotsIn = (world: World): ShipState[] => world.ships.filter((ship) => ship.team === 'player' && isPresent(ship))

/** Whether something that happens every so many seconds happens in this step. */
export const ticks = (age: number, dt: number, every: number): boolean => Math.floor(age / every) > Math.floor((age - dt) / every)

const isAlive = (world: World, id: number | null): boolean => id !== null && world.ships.some((ship) => ship.id === id && ship.alive)

const nestOf = (world: World, raid: RaidState): Vec3 => PLACES[world.place].lair?.position ?? raid.position

export function addRaid(world: World): void {
  const { lair, danger } = PLACES[world.place]
  if (!lair) return
  const { position } = lair
  const orientation = lookRotation(lair.heading)
  world.raid = {
    id: world.nextId++,
    level: danger,
    stage: 'asleep',
    age: 0,
    position,
    lastPosition: position,
    orientation,
    lastOrientation: orientation,
    velocity: vec3(),
    wings: 0,
    lastWings: 0,
    attack: null,
    pause: RAID.firstPause,
    attacks: 0,
    feathers: [],
    furnaceId: null,
    phoenixId: null,
    rings: [],
    flames: [],
    shelters: scatterShelters(world, position),
    egg: null,
    lost: false,
  }
}

function mount(world: World, raid: RaidState, kind: MountedKind, offset: Vec3): number {
  const { id } = addShip(world, {
    kind,
    team: 'pirate',
    level: raid.level,
    position: onBody(raid, offset),
    heading: rotate(raid.orientation, FORWARD),
    mount: { giantId: raid.id, offset, up: UP },
  })
  return id
}

/** Puts together whatever has to be beaten in a stage, in perfect health. Also after a lost fight. */
function prepare(world: World, raid: RaidState, stage: RaidStage): void {
  const { id, position } = raid
  if (stage === 'waking' || stage === 'feathers') {
    world.ships = world.ships.filter((ship) => ship.mount?.giantId !== id)
    raid.feathers = eyeSpots(poseOf(raid, world.time)).map((spot) => mount(world, raid, 'feather', spot))
    raid.furnaceId = mount(world, raid, 'furnace', HEART)
  }
  if (stage === 'heart') {
    const furnace = world.ships.find((ship) => ship.id === raid.furnaceId)
    if (furnace) furnace.hull = specOf(furnace).hull
  }
  if (stage === 'phoenix') {
    world.ships = world.ships.filter((ship) => ship.kind !== 'phoenix' && ship.kind !== 'ember')
    const phoenix = addShip(world, { kind: 'phoenix', team: 'pirate', level: raid.level, position, heading: rotate(raid.orientation, FORWARD) })
    raid.phoenixId = phoenix.id
    world.brains[phoenix.id] = createBrain(nestOf(world, raid), raid.id, 'approach')
  }
}

function begin(raid: RaidState, stage: RaidStage): void {
  raid.stage = stage
  raid.age = 0
  raid.attack = null
  raid.attacks = 0
  raid.pause = RAID.firstPause
}

function advance(world: World, raid: RaidState, stage: RaidStage, events: WorldEvent[]): void {
  begin(raid, stage)
  // The eyes are already there since he woke up.
  if (stage !== 'feathers') prepare(world, raid, stage)
  events.push({ type: 'raidStage', stage, position: raid.position })
}

/** Runs before anybody else moves: decides about the stage and carries the body. */
export function stepRaid(world: World, dt: number, events: WorldEvent[]): void {
  const { raid } = world
  if (!raid) return
  raid.age += dt
  watchPilots(world, raid, events)
  hover(world, raid, dt)
  switch (raid.stage) {
    case 'asleep':
      if (!isDisturbed(world, raid)) break
      raid.level = Math.max(raid.level, ...world.ships.filter((ship) => ship.team === 'player').map((ship) => ship.level))
      advance(world, raid, 'waking', events)
      break
    case 'waking':
      if (raid.age > RAID.wakingSeconds) advance(world, raid, 'feathers', events)
      break
    case 'feathers':
      if (!raid.feathers.some((id) => isAlive(world, id))) advance(world, raid, 'opening', events)
      break
    case 'opening':
      if (raid.age > RAID.openingSeconds) advance(world, raid, 'heart', events)
      break
    case 'heart':
      if (!isAlive(world, raid.furnaceId)) advance(world, raid, 'falling', events)
      break
    case 'falling':
      crack(world, raid, dt, events)
      if (raid.age > RAID.fallingSeconds) advance(world, raid, 'ashes', events)
      break
    case 'ashes':
      if (raid.age > RAID.ashesSeconds) advance(world, raid, 'phoenix', events)
      break
    case 'phoenix':
      followPhoenix(world, raid, events)
      break
  }
}

/** Remembers where he is, because that is where he leaves his egg. */
function followPhoenix(world: World, raid: RaidState, events: WorldEvent[]): void {
  const phoenix = world.ships.find((ship) => ship.id === raid.phoenixId && ship.alive)
  if (phoenix) {
    raid.position = phoenix.position
    return
  }
  world.ships = world.ships.filter((ship) => ship.kind !== 'ember')
  advance(world, raid, 'won', events)
  raid.egg = createEgg(raid.position)
  events.push({ type: 'eggLaid', position: raid.position })
}

function isDisturbed(world: World, raid: RaidState): boolean {
  const guest = nearestPlayer(world, raid.position)
  return (
    (guest !== undefined && distance(guest.position, raid.position) < RAID.wakeRange) ||
    world.projectiles.some((shot) => distance(shot.position, raid.position) < EARSHOT)
  )
}

/** With nobody left the fight stops. Whoever comes back starts the stage again, but never the whole raid. */
function watchPilots(world: World, raid: RaidState, events: WorldEvent[]): void {
  const isLost = !world.ships.some((ship) => ship.team === 'player' && ship.alive)
  if (isLost === raid.lost) return
  raid.lost = isLost
  raid.attack = null
  raid.rings = []
  raid.flames = []
  if (isLost || !isFight(raid.stage)) return
  if (!hasBody(raid.stage)) raid.position = nestOf(world, raid)
  begin(raid, raid.stage)
  prepare(world, raid, raid.stage)
  events.push({ type: 'raidRetried', stage: raid.stage })
}

/** How far his wings want to be open and how quickly they get there. */
function wingsFor({ stage, attack, age }: RaidState): [spread: number, rate: number] {
  if (stage === 'asleep') return [0, 1]
  if (stage === 'waking') return [age < 1 ? 0 : 1, 1.15]
  if (stage === 'falling') return [0.42, 0.5]
  // He wraps the heart up while its light grows, which gives it away from afar.
  if (attack?.type === 'nova') return attack.age < NOVA_FOLDED_SECONDS ? [0.34, 0.9] : [1, 7]
  return [attack?.type === 'cage' ? 0.86 : 1, 1.6]
}

/** Comes closer to whoever attacks him, turns after them and never goes far from the nest. */
function hover(world: World, raid: RaidState, dt: number): void {
  raid.lastPosition = raid.position
  raid.lastOrientation = raid.orientation
  raid.lastWings = raid.wings
  if (!hasBody(raid.stage)) return
  const [spread, rate] = wingsFor(raid)
  raid.wings = damp(raid.wings, spread, rate, dt)

  const prey = raid.stage === 'asleep' || raid.stage === 'falling' ? undefined : nearestPlayer(world, raid.position)
  let wanted = raid.stage === 'falling' ? vec3(0, -18, 0) : vec3()
  const nest = nestOf(world, raid)
  if (prey && raid.attack?.type !== 'nova') {
    const way = sub(addScaled(nest, normalize(sub(prey.position, nest)), HOVER_REACH), raid.position)
    wanted = scale(normalize(way), Math.min(HOVER_SPEED, lengthOf(way) * 0.4))
  }
  raid.velocity = dampVec(raid.velocity, wanted, 0.9, dt)
  raid.position = addScaled(raid.position, raid.velocity, dt)

  if (prey) {
    const { x, y, z } = normalize(sub(prey.position, raid.position))
    const flat = Math.hypot(x, z)
    const gaze = normalize(vec3(x, clamp(y, -MAX_PITCH * flat, MAX_PITCH * flat), z))
    const away = angleBetween(rotate(raid.orientation, FORWARD), gaze)
    if (away > 1e-3) raid.orientation = slerp(raid.orientation, lookRotation(gaze), Math.min(1, (TURN_RATE * dt) / away))
  }
  const spots = eyeSpots(poseOf(raid, world.time))
  for (const { id, mount: held } of world.ships) {
    const index = raid.feathers.indexOf(id)
    if (held && index >= 0) held.offset = spots[index]
  }
}

function crack(world: World, raid: RaidState, dt: number, events: WorldEvent[]): void {
  const rush = raid.age / RAID.fallingSeconds
  if (random(world) > dt * (3 + rush * 11)) return
  const body = bodyOf(poseOf(raid, world.time))
  const { position, radius } = body[Math.floor(random(world) * body.length)]
  const point = onBody(raid, addScaled(position, randomDirection(world), radius))
  events.push({ type: 'birdCracked', position: point, size: randomBetween(world, 0.7, 1.2) * radius })
}

/** Whatever of the raid is hard enough to stop a ship or a shot. */
export function raidSolids(world: World): Sphere[] {
  const { raid } = world
  if (!raid) return []
  // Until he wakes up the hoop is still whole and nobody comes close enough to touch it.
  const shelters = raid.stage === 'asleep' || raid.stage === 'waking' ? [] : raid.shelters.filter(({ standing }) => standing)
  const body = hasBody(raid.stage) ? bodyOf(poseOf(raid, world.time)) : []
  return [...shelters.flatMap(shelterSpheres), ...body.map(({ position, radius }) => ({ position: onBody(raid, position), radius }))]
}

/** An eye follows the nearest pilot. Those that are left take turns in shooting. */
export function thinkFeather(world: World, eye: ShipState, dt: number): PilotInput {
  const input = idleInput()
  const { raid } = world
  if (!raid || !eye.mount) return input
  const forward = rotate(raid.orientation, FORWARD)
  const enemy = raid.stage === 'feathers' ? nearestPlayer(world, eye.position) : undefined
  let aim = forward
  let armed = false
  if (enemy) {
    const lead = sub(leadPoint(eye, enemy, specOf(eye).gun.speed), eye.position)
    if (dot(normalize(lead), forward) > -0.1) {
      aim = normalize(lead)
      armed = lengthOf(lead) < EYE_RANGE && raid.attack?.type !== 'cage'
    }
  }
  const away = turnGun(eye, aim, rotate(raid.orientation, UP), dt)
  const living = raid.feathers.filter((id) => isAlive(world, id))
  const turn = (living.indexOf(eye.id) / living.length) * EYE_ROUND_SECONDS
  const beat = (raid.age + turn) % EYE_ROUND_SECONDS
  input.fire = armed && away < 0.07 && beat < EYE_BURST_SECONDS
  return input
}
