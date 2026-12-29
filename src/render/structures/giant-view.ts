import { type Color, Group, LOD, MathUtils, Mesh, Vector3 } from 'three'
import type { GiantKind, GiantState } from '../../sim/types.ts'
import { flameOf, Plume } from '../effects/plume.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import { poseBetween } from '../pose.ts'
import { lightOf } from '../ships/allegiance.ts'
import type { GiantShape } from './index.ts'
import type { SectionPart, SectionShape } from './structure.ts'

export const groupOf = (parts: readonly SectionPart[]): Group => new Group().add(...parts.map(({ geometry, material }) => new Mesh(geometry, material)))

/** Sections that get simpler from afar measure the distance from their own middle, because the whole ship may be longer than that. */
export function createSectionBody({ parts, far = [], middle }: SectionShape): Group {
  if (far.length === 0) return groupOf(parts)
  const body = new LOD()
  body.position.copy(middle)
  for (const { from, parts: some } of [{ from: 0, parts }, ...far]) {
    const level = groupOf(some)
    level.position.copy(middle).negate()
    body.addLevel(level, from, 0.06)
  }
  return new Group().add(body)
}

/** The hull of a giant. Its guns, whatever covers its heart and the heart itself are ships and draw themselves. */
export class GiantView {
  readonly root = new Group()
  readonly kind: GiantKind
  readonly shape: GiantShape
  private readonly light: Color
  private readonly plumes: Plume[]
  private readonly point = new Vector3()
  private power = 0
  private time = 0

  constructor(kind: GiantKind, shape: GiantShape, isFoe: boolean) {
    this.kind = kind
    this.shape = shape
    this.light = lightOf(isFoe)
    this.plumes = shape.nozzles.map(({ position, radius }) => new Plume(position, radius * 0.86, flameOf(this.light)))
    this.root.add(...shape.sections.map(createSectionBody), ...this.plumes.map(({ mesh }) => mesh))
  }

  update(state: GiantState, alpha: number, dt: number, sprites: SpriteBatch): void {
    this.time += dt
    poseBetween(this.root, state, alpha)
    this.power = MathUtils.damp(this.power, this.effortOf(state), 12, dt)
    for (const plume of this.plumes) plume.update(this.power, dt)
    for (const { position, radius } of this.shape.nozzles) {
      this.point.copy(position).applyMatrix4(this.root.matrixWorld)
      sprites.glow(this.point, radius * MathUtils.lerp(1.6, 3.4, this.power), this.light, 0.2 + this.power)
    }
  }

  private effortOf({ phase, age }: GiantState): number {
    if (phase === 'leaving') return 1
    // With a broken heart the engines cough and go out.
    if (phase === 'dying') return Math.max(0, Math.sin(this.time * 31) * 0.5 + 0.4 - age * 0.16)
    return 0.34 + Math.sin(this.time * 1.7) * 0.03
  }

  dispose(): void {
    this.root.removeFromParent()
    for (const plume of this.plumes) plume.dispose()
  }
}
