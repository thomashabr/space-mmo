import { Color, Group, MathUtils, type Object3D, Vector3, type WebGLRenderer } from 'three'
import { SYSTEM_LOOKS } from '../../content/looks.ts'
import { NEBULAE } from '../../content/nebulae.ts'
import { PLACES, PLANETS, SYSTEMS } from '../../sim/atlas.ts'
import type { PlanetId, SystemId } from '../../sim/types.ts'
import type { Overview } from '../map-view.ts'
import type { Quality } from '../quality.ts'
import { createAsteroidBelt } from './asteroid-belt.ts'
import { BlackHole } from './black-hole.ts'
import { createDustDisc } from './dust-disc.ts'
import { NebulaJob } from './nebula.ts'
import { PlanetView } from './planet-view.ts'
import { Beams } from './pulsar.ts'
import { Sky } from './sky.ts'
import { Sun } from './sun.ts'
import { PaintJob, type PlanetMaps } from './surface-painter.ts'

/** Two suns keep this many of their radii apart and need so many seconds for one turn. */
const DANCE = { gap: 2.4, seconds: 240 }
/** Radius of a star on the map, as a share of the way to the outermost planet. */
const SMALLEST_SUN = 0.009

/** Something that gets ready bit by bit. */
interface Job {
  readonly done: boolean
  work(): void
}

/**
 * One star with everything around it and the sky behind. It can get ready while
 * another system is still on screen, and nothing of it stays once it is disposed of.
 */
export class SystemView {
  readonly id: SystemId
  readonly group = new Group()
  readonly suns: Sun[]
  readonly planets: ReadonlyMap<PlanetId, PlanetView>
  /** How directly a beam of the pulsar shines at the viewer, 0..1. */
  pulse = 0
  /** The clouds that color everything in this system. */
  readonly nebula: NebulaJob
  private readonly renderer: WebGLRenderer
  private readonly fineSize: number
  private readonly sky: Sky
  /** Belts stay with the star while the viewer moves. */
  private readonly belt: ReturnType<typeof createAsteroidBelt> | ReturnType<typeof createDustDisc> | null
  private readonly beams: Beams | null
  private readonly hole: BlackHole | null
  /** Every planet can be seen as a small disc from everywhere, so all of them have a small map. */
  private readonly plain = new Map<PlanetId, PlanetMaps>()
  private fine: { planet: PlanetId; maps: PlanetMaps } | null = null
  private detail: PaintJob | null = null
  private readonly basics: Job[]
  /** Kilometers to the outermost planet. */
  private readonly extent: number

  constructor(renderer: WebGLRenderer, id: SystemId, quality: Quality, pixelRatio: { value: number }) {
    this.id = id
    this.renderer = renderer
    this.fineSize = quality.planetSize
    const { suns, light, belt, special } = SYSTEM_LOOKS[id]
    const { planets, starRadius } = SYSTEMS[id]
    this.extent = Math.max(0, ...planets.map(orbitOf))
    this.nebula = new NebulaJob(renderer, NEBULAE[id], towardsStar(id), quality.skySize)
    this.sky = new Sky(id, this.nebula.sky, quality, pixelRatio)
    this.suns = suns.map((look) => new Sun(look, starRadius))
    this.belt = belt && (belt.kind === 'rocks' ? createAsteroidBelt(belt, quality.beltPoints) : createDustDisc(belt, planets.map(orbitOf)))
    this.beams = special === 'pulsar' ? new Beams(new Color(suns[0].corona)) : null
    this.hole = special === 'hole' ? new BlackHole(renderer, starRadius, this.nebula.sky, quality.skySize) : null

    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    const jobs = planets.map((planet) => new PaintJob(renderer, planet, quality.planetSize / 8))
    this.basics = [this.nebula, ...jobs]
    // Maps can be worn before they are finished, they are only dark until then.
    this.planets = new Map(
      jobs.map((job) => {
        this.plain.set(job.planet, job.maps)
        return [job.planet, new PlanetView(job.planet, new Color(light), job.maps, anisotropy)]
      }),
    )
    const parts: (Object3D | undefined)[] = [
      this.sky.group,
      this.belt ?? undefined,
      this.beams?.mesh,
      this.hole?.mesh,
      ...this.suns.map(({ mesh }) => mesh),
      ...[...this.planets.values()].map(({ group }) => group),
    ]
    this.group.add(...parts.filter((part) => part !== undefined))
  }

  /** Everything that can be seen from afar is there. */
  get ready(): boolean {
    return this.basics.every(({ done }) => done)
  }

  /** Starts painting the detailed map of a planet somebody is about to visit. */
  approach(planet: PlanetId): void {
    if (this.fine?.planet === planet || this.detail?.planet === planet) return
    this.detail?.abandon()
    this.detail = new PaintJob(this.renderer, planet, this.fineSize)
  }

  /** Paints a little more of whatever is missing. */
  work(): void {
    const next = this.basics.find(({ done }) => !done)
    if (next) next.work()
    else if (this.detail) {
      this.detail.work()
      if (this.detail.done) this.dress(this.detail)
    }
  }

  /** Paints everything that can be seen from afar at once. */
  finishBasics(): void {
    while (!this.ready) this.work()
  }

  /** Paints the detailed map as well, best behind a curtain. */
  finish(): void {
    while (!this.ready || this.detail) this.work()
  }

  private dress(job: PaintJob): void {
    const { fine, planets, plain } = this
    if (fine) {
      const old = plain.get(fine.planet)
      if (old) planets.get(fine.planet)?.wear(old)
      fine.maps.dispose()
    }
    this.fine = { planet: job.planet, maps: job.maps }
    planets.get(job.planet)?.wear(job.maps)
    this.detail = null
  }

  /** `viewer` is in kilometers from the star, `magnify` enlarges all bodies for the map and `lift` says how far it is open. */
  update(viewer: Vector3, time: number, { magnify, lift }: Pick<Overview, 'magnify' | 'lift'>): void {
    this.belt?.position.copy(viewer).negate()
    if (this.suns.length === 2) dance(this.suns, time)
    for (const sun of this.suns) {
      // On the map the star grows less than its planets, otherwise it would outshine the inner ones. But even the tiniest has to be found.
      const onMap = Math.max(magnify ** 0.42, (this.extent * SMALLEST_SUN) / sun.radius)
      sun.update(viewer, time, MathUtils.lerp(1, onMap, lift))
    }
    this.pulse = this.beams?.update(viewer, time) ?? 0
    this.hole?.update(viewer, time)
    for (const planet of this.planets.values()) planet.update(viewer, time, magnify)
  }

  dispose(): void {
    this.group.removeFromParent()
    this.sky.dispose()
    this.nebula.dispose()
    this.belt?.geometry.dispose()
    this.belt?.material.dispose()
    this.beams?.dispose()
    this.hole?.dispose()
    this.detail?.abandon()
    this.fine?.maps.dispose()
    for (const sun of this.suns) sun.dispose()
    for (const planet of this.planets.values()) planet.dispose()
    for (const maps of this.plain.values()) maps.dispose()
  }
}

const orbitOf = (planet: PlanetId): number => {
  const { x, y, z } = PLANETS[planet].position
  return Math.hypot(x, y, z)
}

/** The way to the star from the place most pilots see first. */
function towardsStar(id: SystemId): Vector3 {
  const { x, y, z } = PLACES[SYSTEMS[id].places[0]].position
  return new Vector3(-x, -y, -z).normalize()
}

/** The lighter one swings farther out, so their common center stays in the middle of the system. */
function dance([large, small]: Sun[], time: number): void {
  const angle = (time / DANCE.seconds) * Math.PI * 2
  const gap = (large.radius + small.radius) * DANCE.gap
  const share = small.radius / (large.radius + small.radius)
  large.position.set(Math.cos(angle), 0.12 * Math.sin(angle), Math.sin(angle)).multiplyScalar(gap * share)
  small.position.copy(large.position).multiplyScalar(-(1 - share) / share)
}
