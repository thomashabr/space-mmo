import { damageShip } from './combat.ts'
import { CAGE, GROWTH_PER_LEVEL, NOVA, RINGS } from './config.ts'
import { BEAK, behind, onBody, shelterSpheres } from './firebird.ts'
import {
  add,
  addScaled,
  angleBetween,
  clamp,
  cross,
  distance,
  dot,
  lengthOf,
  mix,
  normalize,
  scale,
  segmentSphereEntry,
  smoothstep,
  sub,
  UP,
  type Vec3,
} from './math.ts'
import { stepDash, stepEmbers, stepFlames } from './phoenix.ts'
import { heartOf, pilotsIn, ticks } from './raid.ts'
import { randomDirection } from './random.ts'
import { specOf } from './ships.ts'
import { findShip, nearestPlayer } from './targeting.ts'
import type { FireRing, RaidAttack, RaidStage, RaidState, ShipState, World, WorldEvent } from './types.ts'

// What the Firebird throws at his guests. Everything announces itself well in advance
// and everything can be avoided, so whoever gets hurt knows why.

/** The order of attacks in each stage, over and over. */
const PATTERNS: Partial<Record<RaidStage, readonly RaidAttack['type'][]>> = {
  feathers: ['rings', 'rings', 'cage'],
  heart: ['cage', 'nova', 'rings', 'cage', 'nova'],
  phoenix: ['dash'],
}
/** Whoever is farther away than this is left alone. */
const ATTACK_RANGE = 3200
/** Seconds between two attacks. */
const PAUSES: Partial<Record<RaidStage, number>> = { feathers: 4.6, heart: 2.4, phoenix: 5 }

const growthOf = ({ level }: RaidState): number => 1 + (level - 1) * GROWTH_PER_LEVEL

/** Runs after everybody has moved, because rings, beams and flames care about where ships are now. */
export function stepAttacks(world: World, dt: number, events: WorldEvent[]): void {
  const { raid } = world
  if (!raid) return
  stepRings(world, raid, dt, events)
  stepFlames(world, raid, growthOf(raid), dt, events)
  if (raid.stage === 'phoenix') stepEmbers(world, raid, dt, events)
  const pattern = PATTERNS[raid.stage]
  if (!pattern) return

  const { attack } = raid
  if (attack) {
    attack.age += dt
    if (perform(world, raid, attack, dt, events)) return
    raid.attack = null
    raid.pause = PAUSES[raid.stage] ?? 0
    return
  }
  const prey = nearestPlayer(world, raid.position)
  raid.pause -= dt
  if (raid.pause > 0 || !prey || distance(prey.position, raid.position) > ATTACK_RANGE) return
  raid.attack = start(raid, pattern[raid.attacks % pattern.length], prey, events)
  raid.attacks += 1
}

function start(raid: RaidState, type: RaidAttack['type'], prey: ShipState, events: WorldEvent[]): RaidAttack {
  const heart = heartOf(raid)
  const course = normalize(sub(prey.position, heart))
  switch (type) {
    case 'rings':
      return { type, age: 0, left: RINGS.count }
    case 'cage':
      events.push({ type: 'cageStarted', position: prey.position })
      return { type, age: 0, course }
    case 'nova':
      events.push({ type: 'novaStarted', position: heart })
      return { type, age: 0 }
    case 'dash':
      return { type, age: 0, course, hasHit: false, stunnedAt: null }
  }
}

/** Says whether the attack goes on. */
function perform(world: World, raid: RaidState, attack: RaidAttack, dt: number, events: WorldEvent[]): boolean {
  switch (attack.type) {
    case 'rings':
      return blowRings(world, raid, attack, events)
    case 'cage':
      return closeCage(world, raid, attack, dt, events)
    case 'nova':
      return burn(world, raid, attack.age, dt, events)
    case 'dash':
      return stepDash(world, raid, attack, growthOf(raid), dt, events)
  }
}

// --- Rings ------------------------------------------------------------------

function blowRings(world: World, raid: RaidState, attack: Extract<RaidAttack, { type: 'rings' }>, events: WorldEvent[]): boolean {
  if (attack.left === 0) return false
  if (attack.age < RINGS.firstAfter + (RINGS.count - attack.left) * RINGS.interval) return true
  attack.left -= 1
  const beak = onBody(raid, BEAK)
  const prey = nearestPlayer(world, beak)
  if (!prey) return true
  const course = normalize(sub(prey.position, beak))
  const any = randomDirection(world)
  raid.rings.push({
    id: world.nextId++,
    position: beak,
    lastPosition: beak,
    velocity: scale(course, RINGS.speed),
    radius: 0,
    age: 0,
    targetId: prey.id,
    offset: normalize(addScaled(any, course, -dot(any, course))),
    released: false,
    spent: false,
  })
  events.push({ type: 'ringFired', position: beak })
  return true
}

function stepRings(world: World, raid: RaidState, dt: number, events: WorldEvent[]): void {
  for (const ring of raid.rings) {
    ring.age += dt
    // Blown like a smoke ring, it opens up on its way.
    ring.radius = RINGS.radius * smoothstep(0, 1.1, ring.age)
    follow(world, ring, dt)
    ring.lastPosition = ring.position
    ring.position = addScaled(ring.position, ring.velocity, dt)
    if (!ring.spent) for (const ship of pilotsIn(world)) meet(raid, ring, ship, events)
  }
  raid.rings = raid.rings.filter((ring) => ring.age < RINGS.life)
}

/** Comes for the ship with its rim, so that the middle is always close by. */
function follow(world: World, ring: FireRing, dt: number): void {
  const prey = findShip(world, ring.targetId)
  if (!prey || ring.released) return
  const gap = sub(prey.position, ring.position)
  const heading = normalize(ring.velocity)
  const closing = Math.max(RINGS.speed * 0.4, RINGS.speed - dot(prey.velocity, heading))
  const seconds = lengthOf(gap) / closing
  ring.released = seconds < RINGS.release
  const meeting = addScaled(addScaled(prey.position, prey.velocity, seconds * 0.8), ring.offset, RINGS.radius * RINGS.aside)
  const wanted = normalize(sub(meeting, ring.position))
  ring.velocity = scale(normalize(add(heading, scale(wanted, dt * 4))), RINGS.speed)
}

/** Checks a ship at the moment when it gets from one side of the ring to the other. */
function meet(raid: RaidState, ring: FireRing, ship: ShipState, events: WorldEvent[]): void {
  const axis = normalize(ring.velocity)
  const now = sub(ship.position, ring.position)
  const before = dot(sub(ship.lastPosition, ring.lastPosition), axis)
  const along = dot(now, axis)
  if (before * along > 0) return
  const aside = lengthOf(addScaled(now, axis, -along))
  const rim = RINGS.rim + specOf(ship).radius
  if (aside > ring.radius + rim) return
  ring.spent = true
  if (aside > ring.radius - rim) {
    damageShip(ship, RINGS.damage * growthOf(raid), ship.position, null, events)
    return
  }
  const { shield } = specOf(ship)
  ship.shield = Math.min(shield, ship.shield + shield * RINGS.mending)
  events.push({ type: 'ringPassed', shipId: ship.id, position: ring.position })
}

// --- Cage -------------------------------------------------------------------

/** Seconds until it snaps shut. */
export const CAGE_CLOSED = CAGE.aimSeconds + CAGE.closeSeconds

/** Distance of the beams from their axis, how far they have turned around it and how hot they are. */
export function cageAt(age: number): { radius: number; turn: number; heat: number } {
  const closing = clamp((age - CAGE.aimSeconds) / CAGE.closeSeconds, 0, 1)
  return {
    radius: mix(CAGE.start, CAGE.end, closing ** 1.5),
    turn: age * CAGE.spin,
    heat: smoothstep(CAGE.aimSeconds - 0.3, CAGE.aimSeconds, age) * (1 - smoothstep(CAGE_CLOSED, CAGE_CLOSED + CAGE.fadeSeconds, age)),
  }
}

/** Where each beam runs, seen from the axis. */
export function cageBeams(course: Vec3, age: number): Vec3[] {
  const { radius, turn } = cageAt(age)
  const right = normalize(cross(course, UP))
  const top = cross(right, course)
  return Array.from({ length: CAGE.beams }, (_, i) => {
    const angle = turn + (i / CAGE.beams) * Math.PI * 2
    return add(scale(right, Math.cos(angle) * radius), scale(top, Math.sin(angle) * radius))
  })
}

function closeCage(world: World, raid: RaidState, attack: Extract<RaidAttack, { type: 'cage' }>, dt: number, events: WorldEvent[]): boolean {
  const origin = heartOf(raid)
  const prey = nearestPlayer(world, origin)
  if (prey && attack.age < CAGE.aimSeconds) {
    const wanted = normalize(sub(prey.position, origin))
    const away = angleBetween(attack.course, wanted)
    const share = away < 1e-3 ? 1 : Math.min(1, (CAGE.tracking * dt) / away)
    attack.course = normalize(add(scale(attack.course, 1 - share), scale(wanted, share)))
  }
  const closes = attack.age >= CAGE_CLOSED && attack.age - dt < CAGE_CLOSED
  const burns = attack.age > CAGE.aimSeconds && attack.age < CAGE_CLOSED && ticks(attack.age, dt, CAGE.pulse)
  const beams = burns ? cageBeams(attack.course, attack.age) : []
  if (closes) events.push({ type: 'cageClosed', position: origin })
  for (const ship of closes || burns ? pilotsIn(world) : []) {
    const offset = sub(ship.position, origin)
    const along = dot(offset, attack.course)
    if (along < 0 || along > CAGE.reach) continue
    const aside = addScaled(offset, attack.course, -along)
    const { radius } = specOf(ship)
    const growth = growthOf(raid)
    if (closes && lengthOf(aside) < CAGE.coreRadius + radius) damageShip(ship, CAGE.coreDamage * growth, ship.position, null, events)
    if (beams.some((beam) => distance(beam, aside) < CAGE.beamRadius + radius)) damageShip(ship, CAGE.beamDamage * growth, ship.position, null, events)
  }
  return attack.age < CAGE_CLOSED + CAGE.fadeSeconds
}

// --- Nova -------------------------------------------------------------------

/** A little more than the shelter itself. Being burned while visibly hidden would feel like cheating. */
const SHADE_GENEROSITY = 14

/** Which shelter keeps the flash away from a point, null for none. */
export function shelterFor(raid: RaidState, position: Vec3): number | null {
  const fire = heartOf(raid)
  const index = raid.shelters.findIndex(
    (shelter) => shelter.standing && shelterSpheres(shelter).some((bead) => segmentSphereEntry(fire, position, bead.position, bead.radius + SHADE_GENEROSITY) !== null),
  )
  return index < 0 ? null : index
}

/** The closest place to hide. */
export function nearestShade(raid: RaidState, from: Vec3): Vec3 | null {
  const fire = heartOf(raid)
  const spots = raid.shelters.filter(({ standing }) => standing).map((shelter) => behind(shelter, fire))
  return spots.toSorted((a, b) => distance(a, from) - distance(b, from))[0] ?? null
}

function burn(world: World, raid: RaidState, age: number, dt: number, events: WorldEvent[]): boolean {
  if (age >= NOVA.chargeSeconds && age - dt < NOVA.chargeSeconds) {
    const fire = heartOf(raid)
    events.push({ type: 'novaBurst', position: fire })
    const used = new Set<number>()
    for (const ship of pilotsIn(world)) {
      const index = shelterFor(raid, ship.position)
      if (index !== null) used.add(index)
      else if (distance(ship.position, fire) < NOVA.reach) damageShip(ship, NOVA.damage * growthOf(raid), addScaled(ship.position, normalize(sub(fire, ship.position)), specOf(ship).radius), null, events)
    }
    for (const index of used) {
      const shelter = raid.shelters[index]
      shelter.standing = false
      events.push({ type: 'shelterMelted', index, position: shelter.position })
    }
  }
  return age < NOVA.chargeSeconds + NOVA.restSeconds
}
