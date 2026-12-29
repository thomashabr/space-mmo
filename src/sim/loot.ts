import { PLACES } from './atlas.ts'
import { ROCKS, WAR } from './config.ts'
import { type Wreck, scatter } from './drops.ts'
import { piecesLeft } from './fields.ts'
import { FLOTSAM } from './flotsam/kinds.ts'
import { GIANTS } from './giant-specs.ts'
import { add, clamp, rotate, vec3 } from './math.ts'
import { random, randomBetween } from './random.ts'
import { specOf } from './ships.ts'
import type { Flotsam, FlotsamKind, GiantKind, Ore, Rock, ShipKind, Stock, World, WorldEvent } from './types.ts'

// What is inside of everything that can be destroyed. There is always something.

/**
 * Materials are averages: 1.5 means one piece or two, 0.1 one piece in ten times.
 * Experience and carats of a ship are for each of its levels.
 */
interface Haul extends Stock {
  xp: number
  carats: number
}

const haul = (xp: number, carats: number, scrap = 0, coil = 0, seed = 0): Haul => ({ xp, carats, scrap, coil, seed })

/** Pilots only lose their cargo, see `spillCargo`. */
const NOTHING = haul(0, 0)

const SHIP_HAULS: Record<ShipKind, Haul> = {
  ironclad: NOTHING,
  saturn: NOTHING,
  obelisk: NOTHING,
  kraken: NOTHING,
  vulture: haul(35, 45, 1.5, 0.15),
  condor: haul(90, 130, 3.5, 1, 0.08),
  turret: haul(20, 25, 1, 0.25),
  generator: haul(45, 60, 1, 1),
  // What a heart was worth comes with the giant around it.
  heart: NOTHING,
  battery: haul(30, 40, 1.5, 0.5),
  projector: haul(70, 110, 2, 2, 0.1),
  reactor: NOTHING,
  feather: haul(12, 40, 0.5, 0.2),
  furnace: NOTHING,
  phoenix: haul(0, 250, 0, 4, 3),
  ember: haul(2, 3),
  pelican: haul(30, 60, 4, 1),
  magpie: haul(30, 120, 2, 0.5),
  kestrel: haul(35, 20, 2, 0.5),
  lancet: haul(50, 75, 1.8, 0.5),
  cleaver: haul(50, 75, 2.4, 0.3),
  spinnaker: haul(130, 210, 4, 1.8, 0.12),
  anvil: haul(130, 210, 6, 1.2, 0.12),
}

const GIANT_HAULS: Record<GiantKind, Haul> = {
  bonebreaker: haul(500, 3000, 9, 5, 2),
  marabou: haul(260, 1600, 7, 3, 1),
  meridian: haul(900, 9000, 20, 14, 5),
  hunger: haul(900, 9000, 26, 10, 5),
}

/** What holds usually carry. The rest is worth too much to lose it. */
const CARGO: readonly Ore[] = ['iron', 'iron', 'iron', 'ice', 'ice', 'ice', 'glass', 'glass', 'crystal']

/** The ore of these is an average as well. Without a name it is the one that a place has. */
interface Find extends Haul {
  ore: number
  of?: Ore | 'cargo'
}

const find = (xp: number, carats: number, ore = 0, of?: Find['of'], stock: Partial<Stock> = {}): Find => ({ ...haul(xp, carats), ...stock, ore, of })

const FINDS: Record<FlotsamKind, Find> = {
  crate: find(4, 8, 1, 'cargo'),
  satellite: find(6, 14, 0, undefined, { scrap: 0.8, coil: 0.35 }),
  fuel: find(5, 12, 0, undefined, { scrap: 0.6 }),
  pod: find(9, 34, 0, undefined, { scrap: 0.4 }),
  hulk: find(12, 18, 0, undefined, { scrap: 2.4, coil: 0.3 }),
  jelly: find(5, 5, 0.7),
  manta: find(9, 14, 0.8),
  comet: find(9, 10, 3, 'ice'),
  snowflake: find(3, 5, 0.7, 'ice'),
  lantern: find(4, 16),
  gear: find(6, 12, 0, undefined, { scrap: 1.6 }),
  feather: find(4, 12, 0.6, 'nectar'),
  bell: find(6, 22, 0, undefined, { scrap: 0.8 }),
  dandelion: find(4, 7, 0.9, 'nectar'),
  bottle: find(12, 60, 0, undefined, { seed: 0.1 }),
  teacup: find(5, 9, 0.7, 'cobalt'),
  plate: find(4, 7, 0.6, 'cobalt'),
  teapot: find(16, 36, 2.6, 'cobalt'),
  // Somebody has polished it.
  spoon: find(6, 30, 0, undefined, { scrap: 1 }),
}

/** Half of the ore survives when somebody opens a deposit with guns instead of a drill. */
const SPILLED_SHARE = 0.5

const howMany = (world: World, average: number): number => Math.floor(average + random(world))
/** Large amounts come in more and larger lumps, but never in a swarm. */
const lumps = (amount: number, most: number): number => clamp(Math.round(Math.sqrt(amount) / 2.4), 1, most)

/** Experience and carats go to whoever did it, if that was a pilot. The rest is for everybody. */
function open(world: World, { xp, carats, scrap, coil, seed }: Haul, wreck: Wreck, attackerId: number | null, level = 1): void {
  if (attackerId !== null && world.pilots[attackerId]) {
    scatter(world, 'xp', xp * level, lumps(xp * level, 12), wreck, attackerId)
    scatter(world, 'carats', carats * level, lumps(carats * level, 10), wreck, attackerId)
  }
  for (const [item, average] of [['scrap', scrap], ['coil', coil], ['seed', seed]] as const) {
    const count = howMany(world, average)
    scatter(world, item, count, count, wreck)
  }
}

/** Whoever dares to go farther finds more. */
const daring = (world: World): number => 1 + PLACES[world.place].danger * 0.25

function openFind(world: World, { thing, position, radius, size }: Flotsam, shipId: number): void {
  const { ore, of, xp, carats, ...stock } = FINDS[thing]
  const [least, most] = FLOTSAM[thing].size
  /** Those of a middling size hold what the table says. */
  const share = (size * 2) / (least + most)
  const wreck = { position, velocity: vec3(), radius }
  const pieces = howMany(world, ore * share)
  const kind = of === 'cargo' ? CARGO[Math.floor(random(world) * CARGO.length)] : (of ?? PLACES[world.place].field?.ore ?? 'iron')
  scatter(world, kind, pieces, pieces, wreck)
  const worth = share * daring(world) * randomBetween(world, 0.7, 1.4)
  open(world, { xp: Math.ceil(xp * share), carats: Math.ceil(carats * worth), scrap: stock.scrap * share, coil: stock.coil * share, seed: stock.seed * share }, wreck, shipId)
}

function openRock(world: World, rock: Rock, shipId: number): void {
  const { field } = PLACES[world.place]
  const { position, radius } = rock
  const wreck = { position, velocity: vec3(), radius }
  const size = radius / ROCKS.mountain
  const pieces = rock.ore ? Math.ceil(piecesLeft(world, rock) * SPILLED_SHARE) : howMany(world, 0.55 + size * 4)
  scatter(world, rock.ore ?? field?.ore ?? 'iron', pieces, pieces, wreck)
  // Without any ore there has to be a rough diamond, so nobody ever breaks a rock for nothing.
  const carats = pieces === 0 || random(world) < size ? Math.round((8 + radius * 0.6) * daring(world) * randomBetween(world, 0.7, 1.4)) : 0
  open(world, haul(Math.round(2 + radius * 0.25), carats), wreck, shipId)
}

/** Opens everything that was destroyed in this step. */
export function stepLoot(world: World, events: readonly WorldEvent[]): void {
  for (const event of events) {
    if (event.type === 'rockBroken') openRock(world, event.rock, event.shipId)
    if (event.type === 'flotsamBroken') openFind(world, event.flotsam, event.shipId)
    if (event.type === 'shipDestroyed') {
      const { kind, level, position, velocity, attackerId } = event
      const wreck = { position, velocity, radius: specOf({ kind, level }).radius }
      if (!world.war) open(world, SHIP_HAULS[kind], wreck, attackerId, level)
      // Somebody explodes every few seconds, so in a battle only the work of a pilot leaves something behind.
      else if (attackerId !== null && world.pilots[attackerId]) open(world, SHIP_HAULS[kind], wreck, attackerId, level * WAR.bounty)
    }
    if (event.type === 'giantDestroyed') {
      const { heart, loot } = GIANTS[event.kind]
      const position = add(event.position, rotate(event.orientation, heart))
      const wreck = { position, velocity: event.velocity, radius: 40 }
      open(world, GIANT_HAULS[event.kind], wreck, event.attackerId)
      for (const [item, count] of loot) scatter(world, item, count, count, wreck)
    }
  }
}
