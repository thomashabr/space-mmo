import { Vector3 } from 'three'
import { isEnemyOf } from '../../sim/sides.ts'
import type { Faction, World } from '../../sim/types.ts'
import { LIGHT } from '../palette.ts'
import { copyVec, placeBetween } from '../pose.ts'
import { type GunLook, lookOf } from './gun-looks.ts'
import type { SpriteBatch } from './sprites.ts'
import type { Trail, Trails } from './trails.ts'

const point = new Vector3()
const course = new Vector3()

export function drawBolt(sprites: SpriteBatch, position: Vector3, direction: Vector3, { color, length, width, strength, halo }: GunLook): void {
  sprites.streak(position, direction, length, width, color, strength)
  if (halo > 0) sprites.glow(position, halo, color, strength * 0.5)
}

/** Bolts and missiles on their way. */
export class Shots {
  private readonly trails: Trails
  private readonly missiles = new Map<number, Trail>()

  constructor(trails: Trails) {
    this.trails = trails
  }

  /** In the colors a pilot of this faction would see. */
  draw(world: World, viewer: Faction | null, alpha: number, dt: number, sprites: SpriteBatch): void {
    const flying = new Set<number>()
    for (const shot of world.projectiles) {
      placeBetween(point, shot, alpha)
      if (shot.kind === 'bolt') {
        drawBolt(sprites, point, copyVec(course, shot.velocity).normalize(), lookOf(shot, isEnemyOf(viewer, shot)))
        continue
      }
      flying.add(shot.id)
      let trail = this.missiles.get(shot.id)
      if (!trail) {
        trail = this.trails.create({ color: LIGHT.missile, width: 0.34, seconds: 1.1 })
        this.missiles.set(shot.id, trail)
      }
      trail.extend(point, 0.9, dt)
      sprites.glow(point, 3.4, LIGHT.missile, 1.6)
    }
    for (const [id, trail] of this.missiles) {
      if (flying.has(id)) continue
      trail.released = true
      this.missiles.delete(id)
    }
  }

  clear(): void {
    for (const trail of this.missiles.values()) {
      trail.clear()
      trail.released = true
    }
    this.missiles.clear()
  }
}
