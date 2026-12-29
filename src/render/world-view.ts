import { Color, Group, Mesh, PointLight, Vector3 } from 'three'
import { LOOT_COLORS } from '../content/looks.ts'
import type { Hardpoint } from '../sim/config.ts'
import { GIANTS } from '../sim/giant-specs.ts'
import { FORWARD, rotate, type Vec3, vec3 } from '../sim/math.ts'
import { isCover, isHeart, partsOf } from '../sim/mounts.ts'
import { specOf } from '../sim/ships.ts'
import { isEnemyOf } from '../sim/sides.ts'
import { enemyOf } from '../sim/war.ts'
import { STEP_SECONDS } from '../sim/world.ts'
import type { Faction, FlagshipKind, GiantState, HullId, Loot, PartId, PlaceId, ShipKind, ShipState, World, WorldEvent } from '../sim/types.ts'
import { Arcs } from './effects/arcs.ts'
import { BREAK_LOOKS } from './effects/break-looks.ts'
import { Blasts } from './effects/blasts.ts'
import { Debris } from './effects/debris.ts'
import { GUN_LOOKS, lookOf } from './effects/gun-looks.ts'
import { Handover } from './effects/handover.ts'
import { LootView } from './effects/loot.ts'
import { MiningBeam } from './effects/mining-beam.ts'
import { Seal } from './effects/seal.ts'
import { ShieldRipples } from './effects/shields.ts'
import { Shots } from './effects/shots.ts'
import { SpriteBatch } from './effects/sprites.ts'
import { TestStand } from './effects/test-stand.ts'
import { Trails } from './effects/trails.ts'
import { colorOf } from './flotsam/flotsam-view.ts'
import { LIGHT } from './palette.ts'
import { copyVec, toVector } from './pose.ts'
import type { Quality } from './quality.ts'
import { RaidView } from './raid/raid-view.ts'
import { Scenery, type Viewpoint } from './scenery.ts'
import { lightOf } from './ships/allegiance.ts'
import { ShipView } from './ships/ship-view.ts'
import type { Shipyard } from './ships/shipyard.ts'
import type { Stage } from './stage.ts'
import { GiantView } from './structures/giant-view.ts'
import { Salvos } from './war/salvos.ts'

/** Meters. Anything larger would swallow the pilot who caused it. */
const GREATEST_BLAST = 150

/** Zero for somebody who is already gone. */
const velocityOf = (crowd: readonly { id: number; velocity: Vec3 }[], id: number): Vector3 =>
  toVector(crowd.find((one) => one.id === id)?.velocity ?? vec3())

/** Large explosions look small when they are quick. */
const SLOWNESS: Partial<Record<ShipKind, number>> = {
  condor: 1.4,
  turret: 1.5,
  generator: 1.5,
  heart: 1.5,
  feather: 1.7,
  pelican: 1.9,
  spinnaker: 2,
  anvil: 2.1,
  battery: 1.9,
  projector: 2.3,
  furnace: 2.4,
  phoenix: 2.8,
  reactor: 3.2,
}

/** Candela and meters, for a heart one meter wide. It lights the ribs around it. */
const HEART_GLOW = 18
const HEAT_REACH = 25

/** Seconds of a battle after which nobody believes that a flagship has always been there. */
const LATE_AFTER = 0.6

/** Whoever may appear at any moment. Everything else is built on the way to the place where it is needed. */
const EVERYDAY: readonly ShipKind[] = ['vulture', 'condor', 'kestrel', 'pelican', 'magpie', 'lancet', 'spinnaker', 'cleaver', 'anvil', 'turret', 'generator', 'heart', 'feather', 'furnace', 'phoenix', 'ember']

/** Hidden copies of everything that may appear later, so that its shaders get ready with the rest of the scene. */
function createUnderstudies({ build, structures }: Shipyard): Group {
  const group = new Group()
  group.visible = false
  const parts = [...EVERYDAY.flatMap((kind) => build({ kind }).parts), ...Object.values(structures.giants).flatMap(({ sections }) => sections.flatMap((section) => section.parts))]
  return group.add(...parts.map(({ geometry, material }) => new Mesh(geometry, material)))
}

/** Turns the state of the world into a picture. The rules never know it exists. */
export class WorldView {
  readonly ships = new Map<number, ShipView>()
  readonly testStand = new TestStand()
  /** For whom the pilot of this screen fights. Decides who burns in the colors of an enemy. */
  viewer: Faction | null = null
  readonly giants = new Map<number, GiantView>()
  private readonly raid: RaidView
  private readonly shipyard: Shipyard
  private readonly crowd = new Group()
  private readonly scenery: Scenery
  private readonly sprites = new SpriteBatch(3600)
  private readonly trails = new Trails(190)
  private readonly shots = new Shots(this.trails)
  private readonly loot = new LootView()
  private readonly handover = new Handover((item) => this.lootColors[item])
  private readonly beam = new MiningBeam()
  private readonly seal = new Seal()
  private readonly heat = new PointLight(LIGHT.foe, 0)
  private readonly salvos = new Salvos()
  private readonly ripples = new ShieldRipples(LIGHT.friend)
  private readonly debris = new Debris()
  private readonly arcs = new Arcs()
  private readonly blasts: Blasts
  private readonly lootColors: Record<Loot, Color>
  private readonly point = new Vector3()

  constructor(stage: Stage, quality: Quality, shipyard: Shipyard) {
    this.shipyard = shipyard
    this.scenery = new Scenery(stage, quality, shipyard)
    this.blasts = new Blasts(stage.renderer, shipyard.finishes)
    this.raid = new RaidView(shipyard)
    this.lootColors = Object.fromEntries(Object.entries(LOOT_COLORS).map(([item, color]) => [item, new Color(color)])) as Record<Loot, Color>
    stage.scene.add(
      createUnderstudies(shipyard),
      this.scenery.group,
      this.crowd,
      this.raid.group,
      this.heat,
      this.loot.group,
      this.debris.group,
      this.blasts.group,
      this.seal.mesh,
      this.ripples.group,
      this.trails.mesh,
      this.sprites.mesh,
    )
  }

  /** Shows in the hangar what a part does, with sparks around it if it has just been mounted. */
  demonstrate(shipId: number, hull: HullId, part: PartId, isMounted: boolean): void {
    const ship = this.ships.get(shipId)
    if (!ship) return
    if (isMounted) this.testStand.weld(ship, hull, part, this.blasts)
    else this.testStand.try(ship, hull, part)
  }

  /** Leaves nothing of the previous flight behind. Call when a new world begins. */
  clear(): void {
    this.testStand.stop()
    for (const view of this.ships.values()) {
      view.cutTrails()
      view.dispose()
    }
    this.ships.clear()
    for (const view of this.giants.values()) view.dispose()
    this.giants.clear()
    this.scenery.clear()
    this.leavePlace()
  }

  /** Somebody is on the way to another place. */
  prepare(place: PlaceId): void {
    this.scenery.prepare(place)
  }

  /** Fires and wreckage stay behind when the ship is already somewhere else. */
  private leavePlace(): void {
    this.shots.clear()
    this.blasts.clear()
    this.debris.clear()
    this.arcs.clear()
    this.salvos.clear()
    this.handover.clear()
  }

  /** Reacts to one-off events. Call after every step of the rules. */
  react(events: WorldEvent[], world: World): void {
    for (const event of events) {
      switch (event.type) {
        case 'gunFired': {
          const ship = world.ships.find(({ id }) => id === event.shipId)
          if (ship) this.blasts.muzzle(toVector(event.position), toVector(ship.velocity), lookOf({ ...ship, gun: event.gun }, this.isFoe(ship)))
          this.ships.get(event.shipId)?.kick(event.hardpoint)
          break
        }
        case 'shipHit': {
          const view = this.ships.get(event.shipId)
          const ship = world.ships.find(({ id }) => id === event.shipId)
          if (!view || !ship) break
          const point = toVector(event.position)
          const light = lightOf(this.isFoe(ship))
          const { radius, stretch, upright } = specOf(ship)
          if (event.onShield) this.ripples.spawn(view.root, { radius: radius * 1.2, stretch, upright }, point, light, event.damage > 20 ? 2.4 : 1.3)
          this.blasts.hit(point, event.onShield ? light : LIGHT.missile, ship.team === 'player' ? 0.4 : 1)
          break
        }
        case 'deflected': {
          const view = this.ships.get(event.shipId)
          const part = world.ships.find(({ id }) => id === event.shipId)
          if (view && part) this.ripples.spawn(view.root, { radius: specOf(part).radius * 1.35 }, toVector(event.position), lightOf(this.isFoe(part)), 2.2)
          break
        }
        case 'shipDestroyed': {
          const { kind, level } = event
          const { radius, stretch } = specOf({ kind, level })
          const coat = this.ships.get(event.shipId)?.coat ?? this.shipyard.build({ kind }).coat
          this.blasts.shipBlast(toVector(event.position), toVector(event.velocity), radius + stretch * 0.3, lightOf(this.isFoe(event)), coat, SLOWNESS[kind])
          break
        }
        case 'warped': {
          const ship = world.ships.find(({ id }) => id === event.shipId)
          if (ship) this.blasts.warp(toVector(event.position), toVector(ship.velocity), specOf(ship).radius, lightOf(this.isFoe(ship)))
          break
        }
        case 'cargoSold':
          this.handover.start(event)
          break
        case 'giantCracked':
          this.blasts.crack(toVector(event.position), velocityOf(world.giants, event.giantId), event.size)
          break
        case 'giantDestroyed': {
          const velocity = toVector(event.velocity)
          const { reach, parts } = GIANTS[event.kind]
          const { coat } = this.shipyard.build({ kind: parts.gun, maker: event.faction })
          this.blasts.shipBlast(toVector(event.position), velocity, Math.min(GREATEST_BLAST, reach * 0.32), LIGHT.foe, coat, 2.8)
          const view = this.giants.get(event.giantId)
          if (view) this.debris.breakApart(view, velocity, coat)
          break
        }
        case 'giantLeft': {
          const giant = world.giants.find(({ id }) => id === event.giantId)
          if (giant) this.blasts.leap(toVector(event.position), toVector(event.course), GIANTS[event.kind].reach, lightOf(this.isAgainstUs(giant)))
          break
        }
        case 'salvoFired':
          this.fireSalvo(event, world)
          break
        case 'warStage':
          if (event.stage === 'breach') this.breakShield(world, enemyOf(event.side))
          break
        case 'shipRespawned':
          this.ships.get(event.shipId)?.cutTrails()
          break
        case 'placeEntered':
          this.ships.get(event.shipId)?.cutTrails()
          this.leavePlace()
          break
        case 'missileExploded':
          this.blasts.missileBlast(toVector(event.position))
          break
        case 'shellExploded':
          this.blasts.shellBlast(toVector(event.position), event.radius, GUN_LOOKS.thunder.color)
          break
        case 'rockHit':
          this.blasts.chipOff(toVector(event.position))
          break
        case 'flotsamHit':
          this.blasts.chipOff(toVector(event.position), colorOf(event.flotsam))
          break
        case 'flotsamBroken': {
          const { thing, position, size } = event.flotsam
          this.blasts.fallApart(toVector(position), size, colorOf(event.flotsam), BREAK_LOOKS[thing])
          this.scenery.breakUp(event.flotsam)
          break
        }
        case 'tankExploded':
          this.blasts.tankBlast(toVector(event.position), event.radius)
          break
        case 'rockBroken':
          this.blasts.rockBlast(toVector(event.rock.position), event.rock.radius)
          this.scenery.shatter(event.rock)
          break
        case 'collected':
          this.blasts.catch(toVector(event.position), this.lootColors[event.item], event.item === 'xp' ? 8 : 16)
          break
        case 'hullHit':
          this.blasts.hit(toVector(event.position), LIGHT.missile, 0.8)
          break
        case 'collision':
          this.blasts.scrape(toVector(event.position), velocityOf(world.ships, event.shipId))
          break
        case 'pieceMined':
          this.blasts.chip(toVector(event.position), this.lootColors[event.item])
          break
        case 'gateLit':
          this.blasts.shockwave(toVector(event.position), 5200, 3.4, LIGHT.friend)
          break
        case 'gatePassed':
          this.blasts.passage(toVector(event.position), velocityOf(world.ships, event.shipId), LIGHT.friend)
          break
        case 'discharged':
          this.arcs.strike(toVector(event.position), toVector(event.to), GUN_LOOKS.balllightning.color)
          break
      }
      this.raid.react(event, world, this.blasts)
    }
  }

  private isFoe(party: Pick<ShipState, 'team' | 'faction'>): boolean {
    return isEnemyOf(this.viewer, party)
  }

  /** Giants belong either to the pirates or to one of the sides. */
  private isAgainstUs({ faction }: GiantState): boolean {
    return this.isFoe({ team: faction ? 'navy' : 'pirate', faction })
  }

  private fireSalvo({ giantId, targetId }: Extract<WorldEvent, { type: 'salvoFired' }>, { giants }: World): void {
    const [shooter, target] = [giantId, targetId].map((wanted) => giants.find(({ id }) => id === wanted))
    const [from, to] = [giantId, targetId].map((id) => this.giants.get(id)?.root)
    if (!shooter || !target || !from || !to) return
    this.salvos.fire(shooter.kind as FlagshipKind, from, target.kind as FlagshipKind, to, lightOf(this.isAgainstUs(shooter)))
  }

  /** The moment everybody has been fighting for. */
  private breakShield(world: World, faction: Faction): void {
    const flagship = world.giants.find((giant) => giant.faction === faction)
    if (flagship) this.blasts.shockwave(toVector(flagship.position), GIANTS[flagship.kind].reach * 3, 2.4, lightOf(this.isAgainstUs(flagship)))
  }

  /** `alpha` says how far we are between the previous and the current step of the rules. */
  updateShips(world: World, alpha: number, dt: number): void {
    this.shipyard.work()
    this.sprites.begin()
    this.updateGiants(world, alpha, dt)
    for (const state of world.ships) {
      // Guns would float in the void as long as nobody can see what they are bolted to.
      if (state.mount && !this.giants.has(state.mount.giantId)) continue
      let view = this.ships.get(state.id)
      if (!view) {
        view = new ShipView(this.shipyard, this.trails, world.errands[state.id]?.callsign)
        this.ships.set(state.id, view)
        this.crowd.add(view.root)
      }
      view.update(state, this.isFoe(state), alpha, dt, this.sprites)
    }
    this.raid.update(world, alpha, dt, this.sprites)
    dismiss(this.ships, world.ships)
    dismiss(this.giants, world.giants)
  }

  private updateGiants(world: World, alpha: number, dt: number): void {
    for (const state of world.giants) {
      let view = this.giants.get(state.id)
      if (!view) {
        const isFoe = this.isAgainstUs(state)
        const shape = this.shipyard.giant(state.kind, isFoe)
        if (!shape) continue
        view = new GiantView(state.kind, shape, isFoe)
        // A hull that was not finished in time jumps in a little later.
        if (world.war && world.war.age > LATE_AFTER) this.blasts.leap(toVector(state.position), toVector(rotate(state.orientation, FORWARD)), GIANTS[state.kind].reach, lightOf(isFoe))
        this.giants.set(state.id, view)
        this.crowd.add(view.root)
      }
      view.update(state, alpha, dt, this.sprites)
    }
  }

  /** Runs after the camera has moved, because much of the scenery travels with it. */
  updateSurroundings(world: World, alpha: number, dt: number, from: Viewpoint): void {
    const { sprites, blasts } = this
    this.scenery.update(world, from, world.time + alpha * STEP_SECONDS, dt, sprites)
    this.shots.draw(world, this.viewer, alpha, dt, sprites)
    this.loot.update(world, alpha, dt, sprites)
    this.handover.update((id) => this.ships.get(id)?.root.position, dt, sprites)
    this.drawBeams(world, dt)
    this.drawHeart(world, alpha, dt)
    this.arcs.update(dt, sprites)
    this.salvos.update(dt, sprites, blasts)
    this.debris.update(dt, blasts)
    this.testStand.update(dt, sprites, blasts)
    blasts.update(dt, sprites, from.position)
    this.ripples.update(dt)
    this.trails.update(dt)
    sprites.end()
  }

  private drawBeams(world: World, dt: number): void {
    for (const ship of world.ships) {
      const { id, beam, depositId, drilled } = ship
      const view = this.ships.get(id)
      const ore = beam && world.rocks.find((rock) => rock.id === depositId)?.ore
      if (!view || !beam || !ore) continue
      const to = copyVec(this.point, beam)
      this.beam.draw(outletFor(to, view, specOf(ship).hardpoints), to, this.lootColors[ore], drilled, dt, this.sprites, this.blasts)
    }
  }

  private drawHeart(world: World, alpha: number, dt: number): void {
    // The shield of a flagship hides its heart until the battle is almost won.
    const giant = world.giants.find((one) => !one.faction || (world.war?.stage === 'breach' && one.faction !== world.war.side))
    const parts = giant ? partsOf(world, giant.id).filter((part) => part.alive) : []
    const placeOf = ({ id }: ShipState): Vector3 | null => this.ships.get(id)?.root.position ?? null
    const heart = parts.find(isHeart)
    const place = heart ? placeOf(heart) : null
    const size = heart ? specOf(heart).radius : 0
    this.seal.update(place, size, parts.filter(isCover).flatMap((cover) => placeOf(cover) ?? []), dt, this.sprites)
    const beat = 0.86 + 0.14 * Math.sin(world.time * 5.2)
    this.heat.intensity = place ? HEART_GLOW * size ** 2 * beat : 0
    this.heat.distance = HEAT_REACH * size
    this.heat.color.copy(LIGHT.foe)
    this.raid.light(world, alpha, this.heat)
    if (!place) return
    this.heat.position.copy(place)
    this.sprites.glow(place, size * 2.7, LIGHT.foe, 0.42 * beat)
  }
}

/** The turret with the best view of the rock melts it. */
function outletFor(rock: Vector3, { root }: ShipView, hardpoints: readonly Hardpoint[]): Vector3 {
  const course = rock.clone().sub(root.position)
  const outlets = hardpoints.map(({ position }) => toVector(position).applyMatrix4(root.matrixWorld))
  const boldness = (outlet: Vector3) => outlet.clone().sub(root.position).dot(course)
  return outlets.reduce((best, outlet) => (boldness(outlet) > boldness(best) ? outlet : best))
}

/** Removes the picture of everything that is no longer in the world. */
function dismiss(views: Map<number, { dispose(): void }>, states: readonly { id: number }[]): void {
  for (const [id, view] of views) {
    if (states.some((state) => state.id === id)) continue
    view.dispose()
    views.delete(id)
  }
}
