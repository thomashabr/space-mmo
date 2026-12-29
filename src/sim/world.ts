import { PLACE_IDS, PLACES } from './atlas.ts'
import { openBattle, stepBattle } from './battle.ts'
import { stepWeapons, stepProjectiles } from './combat.ts'
import { resolveCollisions } from './collisions.ts'
import { PLAYER_RESPAWN_SECONDS } from './config.ts'
import { settleDrops, stepDrops } from './drops.ts'
import { stepDocking } from './hub.ts'
import { createChance, isCaught, settleBounty, signalSpot, stepChance } from './encounters/index.ts'
import { provokeFighters, thinkFighter } from './fighters.ts'
import { idleInput, stepFlight, stepReserves } from './flight.ts'
import { addGiantAround, followGiants, stepGiants, thinkTurret } from './giants.ts'
import { skimPlanet, stepHeat } from './hazards.ts'
import { stepLaw } from './law.ts'
import { trade } from './market.ts'
import { stepLoot } from './loot.ts'
import { stepMining } from './mining.ts'
import { carryPart, isGun } from './mounts.ts'
import { dart, thinkEmber, thinkPhoenix } from './phoenix.ts'
import { createPilot, levelOf } from './pilot.ts'
import { isGateLit } from './quests.ts'
import { addRaid, stepRaid, thinkFeather } from './raid.ts'
import { stepAttacks } from './raid-attacks.ts'
import { random, randomBetween } from './random.ts'
import { chargeRush, isRushing, requestRush, stepRush } from './rush.ts'
import { addShip, createShip, specOf } from './ships.ts'
import { ranksOf } from './shop.ts'
import { type Solid, solidsOf } from './solids.ts'
import { stepEgg } from './spoils.ts'
import { postGuards, stepSquads } from './squads.ts'
import { setScene, spillCargo, stepStory } from './story.ts'
import { stepErrands, thinkTrader } from './traders.ts'
import { gatherSurroundings, moveSurroundings } from './surroundings.ts'
import { stepTanks } from './tanks.ts'
import { openTraffic, stepTraffic } from './traffic.ts'
import { alignForJump, requestJump, stepJump } from './travel.ts'
import { enterGate } from './tunnel.ts'
import type { PilotInput, PilotState, PlaceId, ShipState, World, WorldEvent } from './types.ts'
import { stepWarp } from './warp.ts'

export const STEP_SECONDS = 1 / 60

const WANDERER_STAY = [240, 420] as const
const WANDERER_GONE_SECONDS = 150

export function createWorld(seed: number, place: PlaceId = 'harbor'): World {
  const world: World = {
    time: 0,
    now: 0,
    randomState: seed | 0,
    nextId: 1,
    place,
    origin: PLACES[place].position,
    lastOrigin: PLACES[place].position,
    haven: PLACES[place].arrival,
    chance: createChance(),
    bounty: null,
    ships: [],
    projectiles: [],
    rocks: [],
    flotsam: [],
    surroundings: '',
    fuses: [],
    mined: {},
    worn: {},
    drops: [],
    brains: {},
    squads: [],
    errands: {},
    traffic: null,
    season: 0,
    giants: [],
    wanderer: { place: null, timer: 0 },
    gate: 0,
    raid: null,
    war: null,
    pilots: {},
  }
  world.season = Math.floor(random(world) * 100)
  moveWanderer(world)
  return world
}

export function addPlayer(world: World, pilot: PilotState = createPilot()): number {
  const { arrival } = PLACES[world.place]
  const { faction, fit, xp } = pilot
  const ship = addShip(world, { kind: fit.hull, team: 'player', faction, level: levelOf(xp).level, fit, ranks: ranksOf(pilot), ...arrival })
  const isFirst = Object.keys(world.pilots).length === 0
  world.pilots[ship.id] = pilot
  world.gate = isGateLit(pilot) ? 1 : 0
  // The freighter somebody was hired to rob is still where the contract says.
  if (pilot.contract?.goal.type === 'giant') world.wanderer = { place: pilot.contract.goal.place, timer: 0 }
  // Who lives here and how strong they are depends on the pilots they meet, so somebody has to be here first.
  if (isFirst) {
    populate(world, [])
    openTraffic(world, [])
  }
  setScene(world, pilot)
  gatherSurroundings(world)
  return ship.id
}

/** Fills a place with whoever lives there. */
function populate(world: World, events: WorldEvent[]): void {
  const { giant, wandererRoute } = PLACES[world.place]
  postGuards(world, events)
  if (giant) addGiantAround(world, giant.kind, giant.around)
  if (wandererRoute && world.wanderer.place === world.place) addGiantAround(world, 'marabou', wandererRoute)
  addRaid(world)
  openBattle(world, events)
}

/** Replaces one place by another around the ships of the players. */
function enterPlace(world: World, place: PlaceId, events: WorldEvent[], origin = PLACES[place].position): void {
  settleDrops(world, events)
  Object.assign(world, { place, origin, lastOrigin: origin, haven: PLACES[place].arrival, bounty: null })
  world.ships = world.ships.filter((ship) => ship.team === 'player')
  world.projectiles = []
  world.giants = []
  world.raid = null
  world.squads = []
  world.brains = {}
  world.errands = {}
  world.rocks = []
  world.flotsam = []
  world.surroundings = ''
  world.fuses = []
  populate(world, events)
  openTraffic(world, events)
  for (const pilot of Object.values(world.pilots)) setScene(world, pilot)
}

/**
 * Advances the world by one fixed step. Everything a pilot does arrives through
 * `inputs`, keyed by ship, so a server can feed it from the network one day.
 */
export function stepWorld(world: World, inputs: ReadonlyMap<number, PilotInput>, dt = STEP_SECONDS): WorldEvent[] {
  const events: WorldEvent[] = []
  world.time += dt
  gatherSurroundings(world)
  moveSurroundings(world)
  stepGiants(world, dt, events)
  stepRaid(world, dt, events)
  const solids = solidsOf(world)

  // Jumps and giants change the list while everybody takes their turn.
  const crowd = world.ships.slice()
  for (const ship of crowd) {
    ship.lastPosition = ship.position
    ship.lastOrientation = ship.orientation
    if (!ship.alive) continue
    if (ship.warp) {
      stepWarp(ship, ship.warp, dt, events)
      continue
    }
    const input = decide(world, ship, inputs, solids, dt, events)
    ship.sight = input.sight
    if (input.jumpTo) requestJump(world, ship, input.jumpTo, events)
    if (input.rush) requestRush(ship, events)
    if (ship.jump?.phase === 'under way') {
      stepJump(ship, ship.jump, dt, events, (to) => enterPlace(world, to, events))
      continue
    }
    if (isRushing(ship)) {
      stepRush(world, ship, input, dt, events, {
        enter: (to, origin) => enterPlace(world, to, events, origin),
        findSpot: (heading) => signalSpot(world, heading),
        isCaught: () => isCaught(world),
      })
      continue
    }
    chargeRush(ship, dt, events)
    move(world, ship, alignForJump(ship, input, dt, events), solids, dt, events)
  }

  stepProjectiles(world, solids, dt, events)
  resolveCollisions(world, solids, events)
  stepTanks(world, dt, events)
  followGiants(world, events)
  stepBattle(world, dt, events)
  provokeFighters(world, events)
  stepLaw(world, dt, events)
  stepErrands(world, dt, events)
  stepAttacks(world, dt, events)
  stepEgg(world, dt, events)
  stepLoot(world, events)
  stepDrops(world, dt, events)
  for (const ship of world.ships) if (world.pilots[ship.id]) stepStory(world, ship, world.pilots[ship.id], dt, events)
  stepDocking(world, inputs, events)
  stepRespawns(world, dt, events)
  stepSquads(world, dt, events)
  stepTraffic(world, dt, events)
  stepWanderer(world, dt, events)
  const pilot = world.ships.find((ship) => ship.team === 'player')
  settleBounty(world, events)
  if (pilot) stepChance(world, pilot, dt, events)
  return events
}

function decide(
  world: World,
  ship: ShipState,
  inputs: ReadonlyMap<number, PilotInput>,
  solids: readonly Solid[],
  dt: number,
  events: WorldEvent[],
): PilotInput {
  const brain = world.brains[ship.id]
  if (brain) return (ship.kind === 'phoenix' ? thinkPhoenix : thinkFighter)(world, ship, brain, solids, dt, events)
  const errand = world.errands[ship.id]
  if (errand) return thinkTrader(world, ship, errand, dt, events)
  switch (ship.kind) {
    case 'turret':
    case 'battery':
      return thinkTurret(world, ship, dt)
    case 'feather':
      return thinkFeather(world, ship, dt)
    case 'ember':
      return thinkEmber(world, ship)
    default:
      return inputs.get(ship.id) ?? idleInput()
  }
}

function move(world: World, ship: ShipState, input: PilotInput, solids: readonly Solid[], dt: number, events: WorldEvent[]): void {
  const spec = specOf(ship)
  stepReserves(ship, spec, dt)
  if (ship.mount) {
    carryPart(world, ship)
    if (isGun(ship)) stepWeapons(world, ship, spec, input, solids, dt, events)
    return
  }
  if (ship.kind === 'phoenix' && dart(world, ship, dt)) return
  stepFlight(ship, spec, input, dt)
  skimPlanet(world, ship)
  if (ship.team === 'player') {
    stepHeat(world, ship, solids, dt, events)
    enterGate(world, ship, dt, events)
    if (input.trade) trade(world, ship, events)
  }
  const mining = stepMining(world, ship, input, dt, events)
  stepWeapons(world, ship, spec, mining ? { ...input, fire: false } : input, solids, dt, events)
}

function stepRespawns(world: World, dt: number, events: WorldEvent[]): void {
  for (const ship of world.ships) {
    if (ship.alive || ship.team !== 'player') continue
    if (ship.respawnIn === 0) {
      ship.respawnIn = PLAYER_RESPAWN_SECONDS
      if (world.pilots[ship.id]) spillCargo(world, ship, world.pilots[ship.id])
    }
    ship.respawnIn = Math.max(0, ship.respawnIn - dt)
    if (ship.respawnIn > 0) continue
    Object.assign(ship, createShip(ship.id, { ...ship, ...world.haven, mount: undefined }))
    events.push({ type: 'shipRespawned', shipId: ship.id })
  }
}

/** It never moves to where a pilot is, because only somebody who comes later finds it there. */
function moveWanderer(world: World): void {
  const stops = PLACE_IDS.filter((place) => PLACES[place].wandererRoute && place !== world.wanderer.place && place !== world.place)
  world.wanderer = { place: stops[Math.floor(random(world) * stops.length)], timer: randomBetween(world, ...WANDERER_STAY) }
}

/** The freighter travels on after a while, but never from under the eyes or the contract of a player. */
function stepWanderer(world: World, dt: number, events: WorldEvent[]): void {
  const { wanderer } = world
  if (events.some((event) => event.type === 'giantDestroyed' && event.kind === 'marabou')) {
    world.wanderer = { place: null, timer: WANDERER_GONE_SECONDS }
    return
  }
  wanderer.timer -= dt
  const wanted = Object.values(world.pilots).some(({ contract }) => contract?.goal.type === 'giant')
  if (wanderer.timer <= 0 && wanderer.place !== world.place && !(wanted && wanderer.place)) moveWanderer(world)
}
