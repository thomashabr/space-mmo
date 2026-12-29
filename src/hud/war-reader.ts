import { GIANT_NAMES } from '../content/strings.ts'
import { FLAGSHIPS } from '../sim/battle.ts'
import { WAR } from '../sim/config.ts'
import { GIANTS } from '../sim/giant-specs.ts'
import { distance } from '../sim/math.ts'
import { isCover, isHeart, partsOf } from '../sim/mounts.ts'
import { specOf } from '../sim/ships.ts'
import type { Faction, GiantState, PilotState, ShipState, WarState, World } from '../sim/types.ts'
import { enemyOf, frontAt, hasWon } from '../sim/war.ts'
import type { Outline } from './flock-reader.ts'
import type { FlagshipMark, FrontInfo, OrderInfo, SideInfo, WarInfo } from './frame.ts'

/** The heart of a flagship is worth as much as this many of its projectors. */
const HEART_SHARE = 2

/** The battle the pilot is in the middle of. */
export function readWar(world: World, me: ShipState, outlineOf: (giant: GiantState) => Outline): WarInfo | null {
  const { war } = world
  if (!war) return null
  const enemy = enemyOf(war.side)
  const flagship = world.giants.find(({ faction }) => faction === enemy)
  return {
    system: war.system,
    stage: war.stage,
    side: war.side,
    left: war.left,
    ours: sideOf(war, war.side),
    theirs: sideOf(war, enemy),
    order: readOrder(world, war),
    prey: GIANT_NAMES[FLAGSHIPS[enemy]],
    isFalling: flagship?.phase === 'dying',
    flagship: flagship?.phase === 'fight' ? markFlagship(world, war, me, flagship, outlineOf(flagship)) : null,
  }
}

function readOrder({ ships }: World, { order }: WarState): OrderInfo | null {
  if (!order) return null
  const { kind, left: seconds, shipIds, total } = order
  return { kind, left: seconds, total, count: ships.filter(({ id, alive }) => alive && shipIds.includes(id)).length }
}

const sideOf = ({ scores }: WarState, faction: Faction): SideInfo => ({ faction, score: Math.round(scores[faction]), share: scores[faction] / WAR.goal })

function markFlagship(world: World, war: WarState, me: ShipState, { id, kind, position }: GiantState, outline: Outline): FlagshipMark {
  const parts = partsOf(world, id).filter((part) => part.alive)
  const covers = parts.filter(isCover)
  const heart = parts.find(isHeart)
  const health = covers.reduce((sum, cover) => sum + left(cover), 0) + (heart ? left(heart) * HEART_SHARE : 0)
  return {
    ...outline,
    name: GIANT_NAMES[kind],
    level: parts[0]?.level ?? 1,
    distance: distance(position, me.position),
    shield: war.stage === 'clash' ? 1 - war.scores[war.side] / WAR.goal : 0,
    hull: health / (GIANTS[kind].covers.length + HEART_SHARE),
    covers: covers.length,
  }
}

const left = (part: ShipState): number => part.hull / specOf(part).hull

/** Where the fleets are fighting right now, as long as the pilot has something to win there. */
export function readFront(world: World, me: ShipState, pilot: PilotState): FrontInfo | null {
  if (!pilot.faction || world.war || me.jump) return null
  const front = frontAt(world.now)
  if (hasWon(pilot, front) || world.place === front.battlefield) return null
  return { place: front.battlefield, hour: front.hour, side: pilot.faction, left: front.left }
}
