import { type BufferGeometry, Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import { LOOT_COLORS } from '../../content/looks.ts'
import type { Drop, Loot, World } from '../../sim/types.ts'
import { createGlow } from '../ships/finish/materials.ts'
import { LOOT_SHAPES, type LootShape } from './loot-shapes.ts'
import type { SpriteBatch } from './sprites.ts'

interface Look {
  /** Experience is nothing but light. */
  shape: LootShape | null
  size: number
  /** Radians per second. */
  spin: number
  /** Radius and strength of the light around it. */
  halo: readonly [number, number]
}

const ORE: Look = { shape: 'ore', size: 1.35, spin: 1.6, halo: [8, 0.5] }
const RELIC: Look = { shape: 'relic', size: 1, spin: 0.7, halo: [20, 0.45] }

const LOOKS: Record<Loot, Look> = {
  iron: ORE,
  ice: ORE,
  glass: ORE,
  crystal: ORE,
  nectar: { ...ORE, shape: 'drop' },
  pearl: { ...ORE, shape: 'pearl', spin: 0.4 },
  cobalt: { ...ORE, shape: 'cube' },
  core: RELIC,
  spark: RELIC,
  scrap: { shape: 'scrap', size: 1.5, spin: 1.9, halo: [7, 0.34] },
  coil: { shape: 'coil', size: 1.5, spin: 1.3, halo: [11, 0.55] },
  seed: { shape: 'seed', size: 1.7, spin: 0.9, halo: [13, 0.55] },
  carats: { shape: 'diamond', size: 1.15, spin: 2.4, halo: [7, 0.4] },
  xp: { shape: null, size: 1, spin: 0, halo: [4.6, 1.1] },
}

/** Pieces in a hurry draw a line of light, from this speed on. */
const HURRY = 130

const matrix = new Matrix4()
const turn = new Quaternion()
const size = new Vector3()
const point = new Vector3()
const axis = new Vector3()
const course = new Vector3()

/** Everything that floats around until somebody picks it up. */
export class LootView {
  readonly group = new Group()
  private readonly swarms: Record<LootShape, InstancedMesh>
  private readonly colors: Record<Loot, Color>
  private time = 0

  constructor() {
    this.colors = Object.fromEntries(Object.entries(LOOT_COLORS).map(([item, color]) => [item, new Color(color)])) as Record<Loot, Color>
    this.swarms = Object.fromEntries(Object.entries(LOOT_SHAPES).map(([name, { create, limit }]) => [name, createSwarm(create(), limit)])) as Record<LootShape, InstancedMesh>
    this.group.add(...Object.values(this.swarms))
  }

  update(world: World, alpha: number, dt: number, sprites: SpriteBatch): void {
    this.time += dt
    const swarms = Object.values(this.swarms)
    for (const swarm of swarms) swarm.count = 0
    for (const drop of world.drops) this.draw(drop, alpha, sprites)
    for (const swarm of swarms) {
      swarm.visible = swarm.count > 0
      swarm.instanceMatrix.needsUpdate = true
      if (swarm.instanceColor) swarm.instanceColor.needsUpdate = true
    }
  }

  private draw({ id, item, amount, age, position, lastPosition, velocity }: Drop, alpha: number, sprites: SpriteBatch): void {
    const { shape, size: scale, spin, halo } = LOOKS[item]
    const color = this.colors[item]
    const { time } = this
    point.set(lastPosition.x, lastPosition.y, lastPosition.z).lerp(axis.set(position.x, position.y, position.z), alpha)
    const swarm = shape && this.swarms[shape]
    if (swarm && swarm.count < swarm.instanceMatrix.count) {
      axis.set(Math.sin(id), shape === 'relic' ? 3 : Math.cos(id * 1.7), Math.sin(id * 2.3)).normalize()
      turn.setFromAxisAngle(axis, time * spin + id)
      // A handful of carats is a splinter, a fortune is a rock.
      const worth = item === 'carats' ? 0.55 + Math.log10(amount + 1) * 0.36 : 1
      swarm.setMatrixAt(swarm.count, matrix.compose(point, turn, size.setScalar(scale * worth)))
      swarm.setColorAt(swarm.count, color)
      swarm.count++
    }
    const pulse = 0.8 + 0.2 * Math.sin(time * 4 + id)
    // It bursts out of the wreck as a spark and only then cools down to what it is.
    const heat = 1 + 2.2 * Math.exp(-age * 4)
    sprites.glow(point, halo[0], color, halo[1] * pulse * heat)
    if (shape === 'diamond') sprites.glow(point, 4, color, 2.4 * Math.max(0, Math.sin(time * 3.1 + id * 2)) ** 24)
    if (shape === 'relic' || shape === 'seed') {
      const wave = (time * 9 + id * 5) % 26
      sprites.ring(point, 7 + wave, color, 0.3 * (1 - wave / 26))
    }
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z)
    if (speed < HURRY && shape) return
    course.set(velocity.x, velocity.y, velocity.z).divideScalar(speed || 1)
    sprites.streak(point, course, 2 + speed * 0.05, shape ? 0.9 : 0.7, color, 0.9)
  }
}

function createSwarm(geometry: BufferGeometry, limit: number): InstancedMesh {
  const swarm = new InstancedMesh(geometry, createGlow(new Color('#ffffff'), 1), limit)
  // Creates the color buffer now, so that its shader is ready before the first piece appears.
  swarm.setColorAt(0, new Color('#ffffff'))
  swarm.frustumCulled = false
  swarm.count = 0
  return swarm
}
