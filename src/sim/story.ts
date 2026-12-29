import { findLandmark, PLACE_IDS, PLACES } from './atlas.ts'
import { dropItem } from './drops.ts'
import { giveXp } from './experience.ts'
import { distance, scale, vec3 } from './math.ts'
import { emptyCargo } from './pilot.ts'
import { questOf, STORY } from './quests.ts'
import { random } from './random.ts'
import { isPresent } from './ships.ts'
import { isEnemyOf } from './sides.ts'
import { onLandmark } from './solids.ts'
import { springAmbush } from './squads.ts'
import type { FlyingKind, Goal, Item, PilotState, PlaceId, Quest, ShipState, World, WorldEvent } from './types.ts'

// What happens in the world because of quests, and what a pilot gets for them. What is
// inside of wrecks and rocks has its own place in loot.ts.

const XP_FOR_RAID = 1200
/** The gate starts to rebuild itself once the ship with all the parts is this close, but still sees all of it. */
const RELIGHT_RANGE = 2200
const RELIGHT_SECONDS = 9
/** The core lies in the torn hull, between both halves of the wreck. */
const CORE_SPOT = vec3(8, -14, 4)
const AMBUSH: readonly FlyingKind[] = ['condor', 'vulture', 'vulture']

/** How much of the goal is done, for example 7 out of 10. */
export function progressOf(world: World, pilot: PilotState, goal: Goal): { done: number; total: number } {
  switch (goal.type) {
    case 'gather':
      return { done: Math.min(goal.amount, pilot.cargo[goal.item]), total: goal.amount }
    case 'hunt':
      return { done: Math.min(goal.amount, pilot.tally), total: goal.amount }
    case 'giant':
    case 'raid':
      return { done: Math.min(1, pilot.tally), total: 1 }
    case 'relight':
      return { done: world.gate, total: 1 }
    case 'reach':
      return { done: 0, total: 1 }
  }
}

function isDone(world: World, ship: ShipState, pilot: PilotState, goal: Goal): boolean {
  if (goal.type === 'reach') {
    return world.place === goal.place && distance(ship.position, findLandmark(goal.place, goal.landmark).position) < goal.range
  }
  const { done, total } = progressOf(world, pilot, goal)
  return done >= total
}

/** Prepares what the current quest needs in the place the ship has just entered. */
export function setScene(world: World, pilot: PilotState): void {
  if (questOf(pilot)?.id === 'core' && world.place === 'edge') {
    dropItem(world, 'core', onLandmark(findLandmark('edge', 'wreck'), CORE_SPOT), vec3())
  }
}

export function stepStory(world: World, ship: ShipState, pilot: PilotState, dt: number, events: WorldEvent[]): void {
  // Rewards add events of their own, which must not be rewarded again.
  const happened = events.slice()
  for (const event of happened) reward(world, ship, pilot, event, events)
  const quest = questOf(pilot)
  if (!quest) {
    offerContract(world, ship, pilot, events)
    return
  }
  if (!isPresent(ship)) return
  if (quest.goal.type === 'relight') rebuildGate(world, ship, dt, events)
  if (isDone(world, ship, pilot, quest.goal)) finish(world, ship, pilot, quest, events)
}

function reward(world: World, ship: ShipState, pilot: PilotState, event: WorldEvent, events: WorldEvent[]): void {
  const quest = questOf(pilot)
  const goal = quest?.goal
  if (event.type === 'giantDestroyed' && event.kind === 'bonebreaker' && quest?.id === 'spark') {
    dropItem(world, 'spark', event.position, event.velocity)
  }
  if (event.type === 'giantDestroyed' && event.attackerId === ship.id && goal?.type === 'giant' && goal.kind === event.kind) pilot.tally += 1
  // It does not matter who pulled the trigger, as long as they are gone.
  if (event.type === 'shipDestroyed' && goal?.type === 'hunt' && goal.place === world.place) {
    if (isEnemyOf(ship.faction, event) && world.brains[event.shipId]) pilot.tally += 1
  }
  if (event.type === 'traderSaved' && event.shipId === ship.id) {
    pilot.money += event.pay
    giveXp(ship, pilot, event.xp, events)
  }
  if (event.type === 'spoilsTaken' && event.shipId === ship.id) {
    if (goal?.type === 'raid') pilot.tally += 1
    giveXp(ship, pilot, XP_FOR_RAID, events)
  }
}

function rebuildGate(world: World, ship: ShipState, dt: number, events: WorldEvent[]): void {
  if (world.place !== 'harbor' || world.gate >= 1) return
  const gate = findLandmark('harbor', 'gate')
  if (distance(ship.position, gate.position) > RELIGHT_RANGE && world.gate === 0) return
  world.gate = Math.min(1, world.gate + dt / RELIGHT_SECONDS)
  if (world.gate === 1) events.push({ type: 'gateLit', position: gate.position })
}

function finish(world: World, ship: ShipState, pilot: PilotState, quest: Quest, events: WorldEvent[]): void {
  events.push({ type: 'questFinished', shipId: ship.id, quest })
  if (quest.id === 'core') springAmbush(world, ship.position, vec3(0.7, 0.25, 0.6), AMBUSH, events)
  // A drone picks everything up on the spot, so nobody can lose what they have already found.
  if (quest.goal.type === 'gather') pilot.cargo[quest.goal.item] -= quest.goal.amount
  pilot.contract = null
  pilot.tally = 0
  if (pilot.chapter < STORY.length) pilot.chapter += 1
  pilot.money += quest.pay
  giveXp(ship, pilot, quest.xp, events)
  const next = questOf(pilot)
  if (next) events.push({ type: 'questStarted', shipId: ship.id, quest: next })
}

/** Work waits all over the galaxy, wherever there is something to mine or somebody to chase away. */
const DELIVERIES = PLACE_IDS.flatMap((place) => {
  const { field } = PLACES[place]
  return field ? [{ place, item: field.ore }] : []
})
const HUNTING_GROUNDS = PLACE_IDS.filter((place) => PLACES[place].guards.length > 0 && !PLACES[place].giant)
const LAIRS = PLACE_IDS.filter((place) => PLACES[place].lair)
/** Nobody is sent to a place whose danger is further above their level than this. */
const DARING = 2

function pick<T>(world: World, options: readonly T[]): T {
  return options[Math.floor(random(world) * options.length)]
}

/** Work after the story: a boss to beat, a freighter to rob, somebody to chase away or something to carry. */
function offerContract(world: World, ship: ShipState, pilot: PilotState, events: WorldEvent[]): void {
  const roll = random(world)
  const { place: freighter } = world.wanderer
  const isFair = (place: PlaceId): boolean => PLACES[place].danger <= ship.level + DARING
  // Nobody has to beat a boss twice in a row. He comes back only after the pilot has left.
  if (roll < 0.1 && !world.raid) {
    pilot.contract = { id: 'raid', goal: { type: 'raid', place: pick(world, LAIRS) }, xp: 600, pay: 9000 }
  } else if (roll < 0.34 && freighter && isFair(freighter)) {
    const { danger } = PLACES[freighter]
    pilot.contract = { id: 'giant', goal: { type: 'giant', place: freighter, kind: 'marabou' }, xp: 300 + danger * 60, pay: 3200 + danger * 500 }
  } else if (roll < 0.64) {
    const place = pick(world, HUNTING_GROUNDS.filter(isFair))
    const { danger, guards } = PLACES[place]
    pilot.contract = { id: 'patrol', goal: { type: 'hunt', place, amount: guards[0].crew.length }, xp: 160 + danger * 60, pay: 900 + danger * 450 }
  } else {
    const { place, item } = pick(world, DELIVERIES.filter((delivery) => isFair(delivery.place)))
    const { danger } = PLACES[place]
    pilot.contract = { id: 'delivery', goal: { type: 'gather', place, item, amount: 12 }, xp: 180 + danger * 50, pay: 1000 + danger * 400 }
  }
  events.push({ type: 'questStarted', shipId: ship.id, quest: pilot.contract })
}

/** Cargo scatters around a destroyed ship and can be picked up again. */
export function spillCargo(world: World, ship: ShipState, pilot: PilotState): void {
  const lost = pilot.cargo
  pilot.cargo = emptyCargo()
  for (const item of Object.keys(lost) as Item[]) {
    for (let i = 0; i < lost[item]; i++) {
      const throwIn = vec3(random(world) - 0.5, random(world) - 0.5, random(world) - 0.5)
      dropItem(world, item, ship.position, scale(throwIn, 160))
    }
  }
}
