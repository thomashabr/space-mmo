import { ROCKS } from './config.ts'
import { cross, dot, type Vec3 } from './math.ts'
import { random, randomDirection } from './random.ts'
import { BOULDERS, REACH, reachOfStone, STONES } from './stone.ts'
import type { Rock, Sphere, World, WorldEvent } from './types.ts'

// Rocks can be shot to pieces. Nobody has to remember the whole ones, only what has
// been done to the others.

export const isRock = (body: Sphere): body is Rock => 'pieces' in body

/** Too large to break, to tumble or to be taken for a ball. */
const isHuge = ({ radius }: Rock): boolean => radius >= ROCKS.mountain
export const isMountain = (body: Sphere): body is Rock => isRock(body) && isHuge(body)

/** How a rock lies in space. */
export interface RockPose {
  /** Its number in `STONES`. */
  stone: number
  /** It has been turned around this axis by so many radians, and tumbles on by `speed` every second. */
  axis: Vec3
  phase: number
  speed: number
  /** A number of its own from 0 to 1. */
  tint: number
}

const poses = new WeakMap<Rock, RockPose>()

export function poseOf(rock: Rock): RockPose {
  let pose = poses.get(rock)
  if (!pose) {
    const { x, y, z } = rock.position
    const dice = { randomState: Math.round(x * 13 + y * 7 + z * 3) }
    const stone = isHuge(rock) ? BOULDERS[Math.floor(random(dice) * BOULDERS.length)] : Math.floor(random(dice) * STONES.length)
    const axis = randomDirection(dice)
    const speed = isHuge(rock) ? 0 : (0.11 - 0.09 * (rock.radius / ROCKS.mountain)) * (random(dice) < 0.5 ? -1 : 1)
    pose = { stone, axis, speed, phase: random(dice) * Math.PI * 2, tint: random(dice) }
    poses.set(rock, pose)
  }
  return pose
}

/** Size at which a rock is drawn. Mountains fit into their sphere with every peak. */
export const girthOf = (rock: Rock): number => (isHuge(rock) ? rock.radius / REACH.most : rock.radius)

/** Meters from the middle of a mountain to its real surface, along an offset from there. */
export function surfaceOf(mountain: Rock, offset: Vec3): number {
  const { stone, axis, phase } = poseOf(mountain)
  // Back into the axes of the stone, against the way it has been turned.
  const [c, s] = [Math.cos(phase), -Math.sin(phase)]
  const side = cross(axis, offset)
  const along = dot(axis, offset) * (1 - c)
  return girthOf(mountain) * reachOfStone(STONES[stone], offset.x * c + side.x * s + axis.x * along, offset.y * c + side.y * s + axis.y * along, offset.z * c + side.z * s + axis.z * along)
}

/** Damage it takes to break a rock. */
const toughnessOf = (rock: Rock): number => (isHuge(rock) ? Infinity : ROCKS.toughness * rock.radius * rock.radius)

export const isBroken = (world: World, rock: Rock): boolean => (world.worn[rock.id] ?? 0) >= toughnessOf(rock)

export function breakRock(world: World, rock: Rock, shipId: number, events: WorldEvent[]): void {
  world.worn[rock.id] = toughnessOf(rock)
  world.rocks = world.rocks.filter((other) => other !== rock)
  events.push({ type: 'rockBroken', rock, shipId })
}

/** Every hit counts, no matter how long ago the last one was. */
export function wearDown(world: World, rock: Rock, damage: number, shipId: number, events: WorldEvent[]): void {
  if (isBroken(world, rock)) return
  world.worn[rock.id] = (world.worn[rock.id] ?? 0) + damage
  if (isBroken(world, rock)) breakRock(world, rock, shipId, events)
}
