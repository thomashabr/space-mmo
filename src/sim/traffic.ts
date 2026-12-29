import { type LandmarkSpec, PLACES } from './atlas.ts'
import { LANE, MAX_LEVEL, PATROL, TRAFFIC } from './config.ts'
import { DOCKS, laneAlong } from './docks.ts'
import { laneBy } from './lanes.ts'
import { stationOf } from './market.ts'
import { addScaled, clamp, cross, normalize, scale, sub, UP, type Vec3, vec3 } from './math.ts'
import { random, randomBetween, randomDirection } from './random.ts'
import { isPresent, specOf } from './ships.ts'
import { ORES } from './shop.ts'
import { addSquad } from './squads.ts'
import { noseOf } from './targeting.ts'
import { sendTrader } from './traders.ts'
import type { FlyingKind, Lane, Ore, ShipState, Traffic, TraderKind, World, WorldEvent } from './types.ts'

// Who comes by and when. A station never stands empty. Elsewhere somebody passes
// now and then, and where there are traders, pirates are not far.

/** Only places without a master of their own. Nobody flies past a giant or a boss on purpose. */
const isQuiet = (world: World): boolean => world.giants.length === 0 && !world.raid

/** Fills a place with everybody who has been there before the pilots came. */
export function openTraffic(world: World, events: WorldEvent[]): void {
  const station = stationOf(world.place)
  world.traffic = null
  if (!station && (PLACES[world.place].guards.length === 0 || !isQuiet(world))) return
  const [soonest, latest] = station ? TRAFFIC.station : TRAFFIC.firstInWild
  world.traffic = {
    nextTrader: randomBetween(world, soonest, latest),
    nextRaid: randomBetween(world, ...TRAFFIC.firstRaid),
    nextPatrol: TRAFFIC.patrol,
    callsigns: Math.floor(random(world) * 100),
  }
  if (!station) return
  callAt(world, world.traffic, station, 0, LANE.approach)
  callAt(world, world.traffic, station, 1, LANE.approach * 0.4)
  sendWing(world, station.position, TRAFFIC.wing, null, events)
}

export function stepTraffic(world: World, dt: number, events: WorldEvent[]): void {
  const { traffic } = world
  if (!traffic) return
  traffic.nextTrader -= dt
  const station = stationOf(world.place)
  if (station) runStation(world, traffic, station, dt, events)
  else if (isQuiet(world)) runWild(world, traffic, dt, events)
}

/** Pirates leave pilots alone who are still learning to fly. */
const isTroubled = (world: World): boolean => Object.values(world.pilots).some(({ chapter }) => chapter >= TRAFFIC.peaceUntil)

/** At a station everybody is about as strong as the pilots there, elsewhere as strong as the place is dangerous. */
function levelAt(world: World): number {
  const { danger, market } = PLACES[world.place]
  if (!market) return danger
  const best = Math.max(1, ...world.ships.filter((ship) => ship.team === 'player').map((ship) => ship.level))
  return clamp(Math.round(best * 0.6), danger, MAX_LEVEL)
}

/** Patrols that are after somebody are as strong as the one they are after. */
const patrolLevelAt = (world: World): number => Math.max(levelAt(world), ...world.ships.filter((ship) => ship.wanted > 0).map((ship) => ship.level))

const raidersOf = (level: number): FlyingKind[] =>
  level < 3 ? ['vulture', 'vulture'] : level < 6 ? ['vulture', 'vulture', 'vulture'] : ['condor', 'vulture', 'vulture']

const pick = <T>(world: World, options: readonly T[]): T => options[Math.floor(random(world) * options.length)]

const sideways = (world: World): Vec3 => {
  const { x, z } = randomDirection(world)
  return normalize(vec3(x, 0, z))
}

function runStation(world: World, traffic: Traffic, station: LandmarkSpec, dt: number, events: WorldEvent[]): void {
  if (traffic.nextTrader <= 0) {
    traffic.nextTrader = randomBetween(world, ...TRAFFIC.station)
    const booked = new Set(Object.values(world.errands).map((errand) => errand.dock))
    const free = DOCKS.map((_, dock) => dock).filter((dock) => !booked.has(dock))
    if (free.length > 0) callAt(world, traffic, station, pick(world, free), null)
  }

  const isHunting = world.ships.some((ship) => ship.wanted > 0)
  const missing = (isHunting ? TRAFFIC.hunters : TRAFFIC.wing) - world.ships.filter((ship) => ship.team === 'flock' && world.brains[ship.id]).length
  traffic.nextPatrol = missing > 0 ? Math.min(traffic.nextPatrol, isHunting ? TRAFFIC.huntAfter : TRAFFIC.patrol) - dt : TRAFFIC.patrol
  if (traffic.nextPatrol <= 0) sendWing(world, station.position, missing, 0, events)

  if (!isTroubled(world)) return
  traffic.nextRaid -= dt
  if (traffic.nextRaid > 0 || world.ships.some((ship) => ship.team === 'pirate')) return
  traffic.nextRaid = randomBetween(world, ...TRAFFIC.raid)
  const from = addScaled(addScaled(station.position, sideways(world), 1500), UP, randomBetween(world, -120, 320))
  const level = levelAt(world)
  addSquad(world, { crew: raidersOf(level), level, post: from, heading: sub(station.position, from), arrivesIn: 0, visiting: true }, events)
}

function runWild(world: World, traffic: Traffic, dt: number, events: WorldEvent[]): void {
  const pilot = world.ships.find((ship) => ship.team === 'player' && isPresent(ship))
  if (!pilot) return
  hunt(world, traffic, pilot, dt, events)
  if (traffic.nextTrader > 0 || Object.keys(world.errands).length > 0) return
  traffic.nextTrader = randomBetween(world, ...TRAFFIC.wild)
  const lane = laneBy(world, addScaled(pilot.position, noseOf(pilot), 260))
  if (!lane) return

  const level = levelAt(world)
  sendConvoy(world, { lane, level, isHunted: isTroubled(world) && random(world) < TRAFFIC.ambush, callsign: traffic.callsigns++ }, events)
}

interface Convoy {
  lane: Lane
  level: number
  /** Somebody lies in wait for it. */
  isHunted: boolean
  callsign: number
}

/** A trader who passes by, with an escort where the way is dangerous. */
export function sendConvoy(world: World, { lane, level, isHunted, callsign }: Convoy, events: WorldEvent[]): void {
  const convoy = level >= TRAFFIC.escortFrom
  const kind = convoy || random(world) < 0.5 ? 'pelican' : 'magpie'
  const cargo = PLACES[world.place].field?.ore ?? pick(world, ORES)
  const trader = sendTrader(world, { kind, level, lane, dock: null, rest: 0, cargo, callsign })
  if (convoy) {
    const crew: FlyingKind[] = level < 6 ? ['kestrel'] : ['kestrel', 'kestrel']
    addSquad(world, { team: 'flock', crew, level, post: lane.start, position: addScaled(lane.start, lane.course, -90), heading: lane.course, arrivesIn: 0.3, visiting: true, wardId: trader.id }, events)
  }
  if (!isHunted) return
  // They wait until the trader is well on its way, and come out right in front of it.
  const way = LANE.passage * 0.24
  const seconds = way / (specOf(trader).cruiseSpeed * 1.2)
  const aside = normalize(cross(lane.course, randomDirection(world)))
  const from = addScaled(addScaled(lane.start, lane.course, way + 620), aside, 420)
  const crew: FlyingKind[] = convoy ? [...raidersOf(level), 'vulture'] : raidersOf(level)
  addSquad(world, { crew, level, post: from, heading: scale(lane.course, -1), arrivesIn: seconds, visiting: true }, events)
}

/** Out in the wild no patrol is around when somebody robs a trader, but one will be there soon. */
function hunt(world: World, traffic: Traffic, pilot: ShipState, dt: number, events: WorldEvent[]): void {
  const hunters = world.ships.some((ship) => ship.team === 'flock' && world.brains[ship.id])
  traffic.nextPatrol = pilot.wanted > 0 && !hunters ? traffic.nextPatrol - dt : TRAFFIC.patrol / 2
  if (traffic.nextPatrol > 0) return
  const post = addScaled(addScaled(pilot.position, sideways(world), 1400), UP, 160)
  addSquad(world, { team: 'flock', crew: ['kestrel', 'kestrel'], level: patrolLevelAt(world), post, heading: sub(pilot.position, post), arrivesIn: 0, visiting: true }, events)
}

/** Sends a trader to a dock. `along` puts it somewhere on its way instead of letting it jump in. */
function callAt(world: World, traffic: Traffic, station: LandmarkSpec, dock: number, along: number | null): void {
  const kind: TraderKind = random(world) < 0.6 ? 'pelican' : 'magpie'
  sendTrader(world, {
    kind,
    level: levelAt(world),
    lane: laneAlong(station, dock),
    along,
    dock,
    rest: randomBetween(world, ...TRAFFIC.rest),
    // Whatever glitters belongs to the magpies.
    cargo: pick<Ore>(world, kind === 'magpie' ? ['glass', 'crystal', 'pearl'] : ORES),
    callsign: traffic.callsigns++,
  })
}

/** Patrols circle a station far enough outside to stay clear of the lanes. */
function sendWing(world: World, post: Vec3, size: number, arrivesIn: number | null, events: WorldEvent[]): void {
  const out = sideways(world)
  addSquad(
    world,
    {
      team: 'flock',
      crew: Array.from({ length: size }, () => 'kestrel' as const),
      level: patrolLevelAt(world),
      post,
      position: addScaled(post, out, PATROL.radius),
      heading: cross(UP, out),
      arrivesIn: arrivesIn ?? undefined,
    },
    events,
  )
}
