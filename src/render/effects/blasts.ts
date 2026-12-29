import { type BufferGeometry, Color, Group, InstancedMesh, type Material, MathUtils, Matrix4, Quaternion, Vector3, type WebGLRenderer } from 'three'
import type { Finishes } from '../ships/finish/finishes.ts'
import type { BreakLook } from './break-looks.ts'
import { createWreckage } from '../ships/wreckage.ts'
import { Fireballs } from './fireballs.ts'
import type { GunLook } from './gun-looks.ts'
import type { SpriteBatch } from './sprites.ts'

interface Spark {
  position: Vector3
  velocity: Vector3
  age: number
  seconds: number
  width: number
  color: Color
}

interface Flash {
  shape: 'glow' | 'ring'
  position: Vector3
  velocity: Vector3
  age: number
  seconds: number
  /** Radius at the start and at the end. */
  size: [number, number]
  color: Color
  strength: number
}

interface Shard {
  position: Vector3
  velocity: Vector3
  axis: Vector3
  spin: number
  age: number
  seconds: number
  size: number
  /** Paint of a piece of armor, null for a piece of the bare frame. */
  paint: Color | null
}

const SHARD_LIMIT = 90
const SHARD_SECONDS = 2.6
const SPARK_LIMIT = 700
const WHITE_HOT = new Color('#fff3df')
const EMBER = new Color('#ff7a2e')
const ROCK_DUST = new Color('#d9b98a')
/** Paint on the pieces is scorched. */
const SCORCHED = 0.62

const scratch = new Vector3()
const matrix = new Matrix4()
const rotation = new Quaternion()
const scaling = new Vector3()
const scorched = new Color()
const WHITE = new Color('#ffffff')

/** Fire, sparks, flashes, shockwaves and flying pieces. */
export class Blasts {
  readonly group = new Group()
  private readonly sparks: Spark[] = []
  private readonly flashes: Flash[] = []
  private readonly shards: Shard[] = []
  private readonly fires: Fireballs
  private readonly armor: InstancedMesh
  private readonly frames: InstancedMesh

  constructor(renderer: WebGLRenderer, finishes: Finishes) {
    const wreckage = createWreckage()
    this.fires = new Fireballs(renderer)
    this.armor = createSwarm(wreckage.armor, finishes.paint())
    this.frames = createSwarm(wreckage.frame, finishes.metal)
    this.group.add(this.armor, this.frames, this.fires.mesh)
  }

  muzzle(position: Vector3, velocity: Vector3, { color, flash }: GunLook): void {
    this.flash('glow', position, velocity, 0.05 + flash * 0.012, [1.1 * flash, 0.4 * flash], color, 1.5)
  }

  /** `scale` tones down hits on the player's own ship, which happen right in front of the camera. */
  hit(position: Vector3, color: Color, scale: number): void {
    this.flash('glow', position, scratch.set(0, 0, 0), 0.09, [2.5 * scale, 5 * scale], WHITE_HOT, 1.6 * scale)
    this.burst(position, scratch.set(0, 0, 0), 7, 95, 0.28, 0.32, color)
  }

  /** Something without a crew is hit. */
  chipOff(position: Vector3, dust = ROCK_DUST): void {
    this.flash('glow', position, scratch.set(0, 0, 0), 0.12, [3, 7], dust, 0.7)
    this.burst(position, scratch.set(0, 0, 0), 6, 60, 0.4, 0.35, dust)
  }

  /** A rock gives way: a cloud of dust, and light that was hidden inside of it. */
  rockBlast(position: Vector3, radius: number): void {
    const still = new Vector3()
    this.flash('glow', position, still, 0.2, [radius * 0.8, radius * 2.4], WHITE_HOT, 1.1)
    this.flash('ring', position, still, 0.55, [radius * 0.7, radius * 2.6], ROCK_DUST, 0.16)
    for (let i = 0; i < 5; i++) {
      const drift = randomInside(radius * 0.7)
      this.flash('glow', scratch.copy(position).add(drift), drift, 1.8, [radius * 1.1, radius * 2.3], ROCK_DUST, 0.16)
    }
    this.burst(position, still, 22, 50 + radius * 3, 0.9, 0.45, ROCK_DUST)
  }

  /** Something that was floating around falls apart. Its pieces are drawn by whoever has drawn the whole. */
  fallApart(position: Vector3, size: number, color: Color, { flash, ring, splinters, pace, seconds, puffs, hot }: BreakLook): void {
    const still = new Vector3()
    if (flash > 0) this.flash('glow', position, still, 0.24, [size * 0.6, size * 2], hot ? WHITE_HOT : color, flash)
    if (ring > 0) this.flash('ring', position, still, seconds * 0.6, [size * 0.5, size * 3.2], color, ring)
    for (let i = 0; i < puffs; i++) {
      const drift = randomInside(size * 0.6)
      this.flash('glow', scratch.copy(position).add(drift), drift.multiplyScalar(0.5), seconds * 1.5, [size * 0.7, size * 1.7], hot ? ROCK_DUST : color, 0.13)
    }
    this.burst(position, still, splinters, size * pace, seconds, 0.4, hot ? EMBER : color)
  }

  /** Whatever was in a tank burns all at once. */
  tankBlast(position: Vector3, reach: number): void {
    const still = new Vector3()
    this.flash('glow', position, still, 0.3, [reach * 0.15, reach * 0.7], WHITE_HOT, 2.4)
    this.flash('glow', position, still, 1.1, [reach * 0.4, reach * 0.95], EMBER, 0.5)
    this.flash('ring', position, still, 0.7, [reach * 0.1, reach * 1.1], EMBER, 0.4)
    this.fires.add(position, still, reach * 0.34, 2.1)
    for (let i = 0; i < 4; i++) {
      const away = randomInside(reach * 0.32)
      this.fires.add(scratch.copy(position).add(away), away.multiplyScalar(0.7), reach * MathUtils.randFloat(0.1, 0.2), MathUtils.randFloat(1.2, 1.9), { delay: MathUtils.randFloat(0, 0.3) })
    }
    this.burst(position, still, 44, reach * 2.2, 1, 0.7, EMBER)
  }

  /** Something arrives at the ship. */
  catch(position: Vector3, color: Color, size: number): void {
    const still = new Vector3()
    this.flash('glow', position, still, 0.22, [size * 0.5, size], color, 0.7)
  }

  scrape(position: Vector3, velocity: Vector3): void {
    this.flash('glow', position, velocity, 0.2, [4, 12], WHITE_HOT, 1.4)
    this.burst(position, velocity, 26, 90, 0.6, 0.3, EMBER)
  }

  missileBlast(position: Vector3): void {
    const still = new Vector3()
    this.flash('glow', position, still, 0.24, [9, 30], WHITE_HOT, 2)
    this.flash('ring', position, still, 0.4, [4, 46], EMBER, 0.14)
    this.fires.add(position, still, 17, 1.3)
    this.burst(position, still, 26, 150, 0.6, 0.5, EMBER)
  }

  /** A shell of our own bursts. `reach` is how far it hurts. */
  shellBlast(position: Vector3, reach: number, color: Color): void {
    const still = new Vector3()
    this.flash('glow', position, still, 0.26, [reach * 0.18, reach * 0.62], WHITE_HOT, 1.7)
    this.flash('glow', position, still, 0.5, [reach * 0.3, reach * 0.9], color, 0.9)
    this.flash('ring', position, still, 0.42, [reach * 0.12, reach], color, 0.6)
    this.fires.add(position, still, reach * 0.42, 0.9, { heat: 0.8 })
    this.burst(position, still, 18, reach * 3.6, 0.42, 0.42, color)
  }

  /** Melted stone flying back from the mining beam. */
  spatter(position: Vector3, course: Vector3, color: Color): void {
    this.burst(position, scratch.copy(course).multiplyScalar(-24), 1, 46, 0.5, 0.34, color)
  }

  /** A piece of ore breaks loose. */
  chip(position: Vector3, color: Color): void {
    const still = new Vector3()
    this.flash('glow', position, still, 0.24, [3, 11], color, 1.5)
    this.flash('ring', position, still, 0.4, [2, 16], color, 0.7)
    this.burst(position, still, 14, 70, 0.5, 0.4, color)
  }

  /** One of many explosions running along a dying giant. */
  crack(position: Vector3, velocity: Vector3, size: number): void {
    this.flash('glow', position, velocity, 0.3, [size * 0.8, size * 4], WHITE_HOT, 2.2)
    this.fires.add(position, velocity, size * 2.6, 1.9)
    this.burst(position, velocity, 14, size * 14, 1.1, Math.max(0.5, size * 0.07), EMBER)
  }

  /** Something enormous wakes up or dies. `reach` is where its wave gets lost in the dark. */
  shockwave(position: Vector3, reach: number, seconds: number, light: Color): void {
    const still = new Vector3()
    this.flash('glow', position, still, seconds * 0.22, [reach * 0.05, reach * 0.3], WHITE_HOT, 1.6)
    this.flash('ring', position, still, seconds, [reach * 0.07, reach], light, 0.4)
    this.flash('ring', position, still, seconds * 0.65, [reach * 0.04, reach * 0.46], WHITE_HOT, 0.2)
  }

  /** Something as long as a city jumps away and leaves a streak of light behind. */
  leap(position: Vector3, course: Vector3, size: number, light: Color): void {
    const still = new Vector3()
    this.flash('glow', position, still, 1.4, [size * 0.5, size * 2.2], light, 1.1)
    this.flash('ring', position, still, 2.2, [size * 0.3, size * 3.4], light, 0.4)
    for (let i = 0; i < 40; i++) {
      const start = randomInside(size * 0.5).add(position)
      this.sparks.push({ position: start, velocity: course.clone().multiplyScalar(MathUtils.randFloat(600, 3200)), age: 0, seconds: MathUtils.randFloat(1, 2.4), width: 3, color: light })
    }
  }

  /** The film inside the gate gives way to a ship and travels with it for a moment. */
  passage(position: Vector3, velocity: Vector3, light: Color): void {
    this.flash('glow', position, velocity, 0.6, [30, 190], light, 0.9)
    this.flash('ring', position, velocity, 1.2, [14, 190], light, 1)
    this.flash('ring', position, velocity, 1.7, [8, 120], WHITE_HOT, 0.5)
  }

  /** A ship drops out of its warp, or dives into it. */
  warp(position: Vector3, velocity: Vector3, size: number, light: Color): void {
    this.flash('glow', position, velocity, 0.42, [size * 1.5, size * 5.5], light, 1.5)
    this.flash('ring', position, velocity, 0.6, [size * 0.8, size * 5], light, 0.55)
  }

  /**
   * `size` is the radius of the ship that blew up, `coat` the colors of its armor.
   * `slowness` stretches everything, because large explosions look small when they are quick.
   */
  shipBlast(position: Vector3, velocity: Vector3, size: number, light: Color, coat: readonly Color[], slowness = 1): void {
    const drift = velocity.clone().multiplyScalar(0.45)
    this.flash('glow', position, drift, 0.2 * slowness, [size * 2, size * 11], WHITE_HOT, 3)
    this.flash('glow', position, drift, 1.4 * slowness, [size * 5, size * 9], EMBER, 0.4)
    this.flash('ring', position, drift, 0.8 * slowness, [size, size * 15], light, 0.16 / slowness)
    this.fires.add(position, drift, size * 4.2, 2.4 * slowness)
    for (let i = 0; i < 5; i++) {
      const away = randomInside(size * 3)
      this.fires.add(scratch.copy(position).add(away), away.multiplyScalar(0.6 / slowness).add(drift), size * MathUtils.randFloat(1.3, 2.6), MathUtils.randFloat(1.2, 2) * slowness, { delay: MathUtils.randFloat(0, 0.45) * slowness })
    }
    const speed = size / slowness
    this.burst(position, drift, 60, speed * 26, 1.1 * slowness, 0.8 * slowness, EMBER)
    this.burst(position, drift, 26, speed * 40, 0.7 * slowness, 0.5 * slowness, WHITE_HOT)
    for (let i = 0; i < 20; i++) {
      this.shards.push({
        position: position.clone().add(randomInside(size * 0.6)),
        velocity: drift.clone().add(randomInside(speed * 9)),
        axis: new Vector3().randomDirection(),
        spin: MathUtils.randFloat(2, 11) / slowness,
        age: MathUtils.randFloat(0, 0.6),
        seconds: SHARD_SECONDS * slowness,
        size: size * MathUtils.lerp(0.08, 0.36, Math.random() ** 2),
        paint: i % 5 < 3 ? coat[i % coat.length] : null,
      })
    }
    if (this.shards.length > SHARD_LIMIT) this.shards.splice(0, this.shards.length - SHARD_LIMIT)
  }

  private flash(
    shape: Flash['shape'],
    position: Vector3,
    velocity: Vector3,
    seconds: number,
    size: [number, number],
    color: Color,
    strength: number,
  ): void {
    this.flashes.push({ shape, position: position.clone(), velocity: velocity.clone(), age: 0, seconds, size, color, strength })
  }

  private burst(
    position: Vector3,
    drift: Vector3,
    count: number,
    speed: number,
    seconds: number,
    width: number,
    color: Color,
  ): void {
    for (let i = 0; i < count && this.sparks.length < SPARK_LIMIT; i++) {
      const velocity = new Vector3().randomDirection().multiplyScalar(speed * MathUtils.lerp(0.25, 1, Math.random()))
      this.sparks.push({
        position: position.clone(),
        velocity: velocity.add(drift),
        age: 0,
        seconds: seconds * MathUtils.randFloat(0.5, 1.2),
        width,
        color,
      })
    }
  }

  clear(): void {
    this.sparks.length = this.flashes.length = this.shards.length = 0
    this.fires.clear()
  }

  update(dt: number, sprites: SpriteBatch, eye: Vector3): void {
    this.fires.update(dt, eye)
    advance(this.sparks, dt, (spark) => spark.seconds)
    advance(this.flashes, dt, (flash) => flash.seconds)
    advance(this.shards, dt, (shard) => shard.seconds)

    for (const { position, velocity, age, seconds, width, color } of this.sparks) {
      velocity.multiplyScalar(Math.exp(-1.6 * dt))
      const speed = velocity.length()
      const fade = 1 - age / seconds
      sprites.streak(position, scratch.copy(velocity).divideScalar(speed || 1), 1 + speed * 0.045, width, color, fade * 2.2)
    }
    for (const { shape, position, age, seconds, size, color, strength } of this.flashes) {
      const t = age / seconds
      const radius = MathUtils.lerp(size[0], size[1], 1 - (1 - t) ** 3)
      sprites[shape](position, radius, color, strength * (1 - t) ** 1.6)
    }
    this.drawShards(sprites)
  }

  private drawShards(sprites: SpriteBatch): void {
    this.armor.count = this.frames.count = 0
    for (const { position, axis, spin, age, seconds, size, paint } of this.shards) {
      const left = 1 - age / seconds
      rotation.setFromAxisAngle(axis, age * spin)
      scaling.setScalar(size * Math.min(1, left * 3))
      const swarm = paint ? this.armor : this.frames
      swarm.setMatrixAt(swarm.count, matrix.compose(position, rotation, scaling))
      swarm.setColorAt(swarm.count, scorched.copy(paint ?? WHITE).multiplyScalar(SCORCHED))
      swarm.count++
      sprites.glow(position, size * 1.6, EMBER, left ** 3 * 0.8)
    }
    for (const swarm of [this.armor, this.frames]) {
      swarm.instanceMatrix.needsUpdate = true
      if (swarm.instanceColor) swarm.instanceColor.needsUpdate = true
    }
  }
}

function createSwarm(geometry: BufferGeometry, material: Material): InstancedMesh {
  const swarm = new InstancedMesh(geometry, material, SHARD_LIMIT)
  // Creates the color buffer now, so that its shader is ready before the first explosion.
  swarm.setColorAt(0, WHITE)
  swarm.frustumCulled = false
  swarm.count = 0
  return swarm
}

function randomInside(radius: number): Vector3 {
  return new Vector3().randomDirection().multiplyScalar(radius * Math.cbrt(Math.random()))
}

/** Moves everything along and drops what has burned out. */
function advance<T extends { position: Vector3; velocity: Vector3; age: number }>(
  items: T[],
  dt: number,
  secondsOf: (item: T) => number,
): void {
  let kept = 0
  for (const item of items) {
    item.age += dt
    if (item.age >= secondsOf(item)) continue
    item.position.addScaledVector(item.velocity, dt)
    items[kept++] = item
  }
  items.length = kept
}
