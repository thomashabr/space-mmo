import { Vector3 } from 'three'
import { Sound } from './audio/sound.ts'
import { FrameReader } from './hud/frame-reader.ts'
import { Hud } from './hud/hud.ts'
import { html } from './hud/svg.ts'
import { Controls } from './input/controls.ts'
import { CameraRig } from './render/camera-rig.ts'
import { MapView } from './render/map-view.ts'
import { copyVec } from './render/pose.ts'
import type { TunnelState } from './render/effects/tunnel.ts'
import type { Quality } from './render/quality.ts'
import { ResolutionGovernor } from './render/resolution-governor.ts'
import { Bridge } from './render/ships/bridge/index.ts'
import { HULL_VIEWS } from './render/ships/hulls/views.ts'
import type { Shipyard } from './render/ships/shipyard.ts'
import type { Stage } from './render/stage.ts'
import { Turntable } from './render/turntable.ts'
import { WorldView } from './render/world-view.ts'
import type { SaveFile } from './save.ts'
import { loadSettings, saveSettings } from './settings.ts'
import { PLANETS, SYSTEMS, systemOf } from './sim/atlas.ts'
import { buyPlan, craft, refine } from './sim/craft.ts'
import { HUB, HUB_PRICES, moor } from './sim/hub.ts'
import { marketAt } from './sim/market.ts'
import { distance, type Vec3 } from './sim/math.ts'
import { slotOf } from './sim/parts.ts'
import { questOf } from './sim/quests.ts'
import { wayBetween } from './sim/routes.ts'
import { refit, specOf } from './sim/ships.ts'
import { acquire, improve, offersFor, ranksOf, sellCargo } from './sim/shop.ts'
import { solidsOf } from './sim/solids.ts'
import { noseOf } from './sim/targeting.ts'
import { take } from './sim/trading-floor.ts'
import { headingOf, systemPosition, travelPace } from './sim/travel.ts'
import { tunnelDepth } from './sim/tunnel.ts'
import type { Faction, Ore, PartId, PilotInput, PilotState, PlaceId, RaidStage, ShipState, World, WorldEvent } from './sim/types.ts'
import { enlist, frontAt, isBattlefield } from './sim/war.ts'
import { addPlayer, createWorld, STEP_SECONDS, stepWorld } from './sim/world.ts'
import { Enlist } from './ui/enlist.ts'
import { Hub } from './ui/hub/hub.ts'
import { LootReveal, REVEAL_SECONDS } from './ui/loot-reveal.ts'
import { MapScreen } from './ui/map-screen.ts'
import { readRealm } from './ui/realm.ts'
import { PauseMenu } from './ui/pause-menu.ts'

type Phase = 'docked' | 'flying' | 'map' | 'paused'

/** Where every flight begins. */
export const HOME: PlaceId = HUB
const LAUNCH_SECONDS = 1.7
/** How long it takes to go dark on arrival. The style sheet fades just as long. */
const BLINK_SECONDS = 0.45
/** After a longer freeze the game continues instead of catching up. */
const MAX_FRAME_SECONDS = 0.1
const AUTOSAVE_SECONDS = 15
/** From this many radii on, a planet is worth a detailed map. */
const APPROACH_RADII = 9
/** Meters at which the pilot no longer feels a ship blow up. */
const BLAST_RANGE = 1500
/** The guns of a flagship are felt much farther away. */
const SALVO_RANGE = 4200
/** How much the pilot feels of the life of the Firebird. */
const STAGE_SHAKES: Partial<Record<RaidStage, number>> = { waking: 0.7, opening: 0.6, ashes: 1, phoenix: 0.8 }

/** Connects rules, picture, HUD, controls and sound, and decides which of them run. */
export class Game {
  phase: Phase = 'docked'
  world: World
  /** Lets tests and demos fly the ship. Null leaves it to the player. */
  autopilot: ((world: World, id: number) => PilotInput) | null = null
  readonly rig: CameraRig
  private myId = 0
  private readonly stage: Stage
  private readonly root: HTMLElement
  private readonly view: WorldView
  private readonly shipyard: Shipyard
  private readonly saveFile: SaveFile
  private readonly bridge: Bridge
  private readonly turntable: Turntable
  private readonly reader: FrameReader
  private readonly hud: Hud
  private readonly controls: Controls
  private readonly sound: Sound
  private readonly hub: Hub
  private readonly enlist: Enlist
  /** The harbor master has taken over, and the screen is going dark. */
  private docking = false
  /** Chosen since the last flight. Their commander wants to say hello. */
  private newSide: Faction | null = null
  private readonly pauseMenu: PauseMenu
  private readonly loot = new LootReveal()
  private readonly mapView = new MapView()
  private readonly mapScreen: MapScreen
  private readonly governor = new ResolutionGovernor()
  private readonly settings = loadSettings()
  private readonly velocity = new Vector3()
  /** Where the eye is in the whole system, in kilometers from the star. */
  private readonly viewer = new Vector3()
  private readonly lastViewer = new Vector3()
  private readonly upright = matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 600px)')
  /** Set when the player prefers to hold the phone upright. */
  private fliesUpright = false
  /** 0 on the turntable, 1 in full flight. */
  private launch = 0
  private lastTime = 0
  private rest = 0
  private sinceSave = 0
  /** A jump somebody asked for since the last step. */
  private wish: PlaceId | null = null
  private wantsToTrade = false
  private wantsToRush = false
  /** Parts the pilot already knows they can afford. */
  private knownOffers: PartId[] = []

  constructor(root: HTMLElement, stage: Stage, quality: Quality, shipyard: Shipyard, saveFile: SaveFile) {
    this.root = root
    this.stage = stage
    this.shipyard = shipyard
    this.saveFile = saveFile
    this.world = this.createFlight(saveFile.load())
    this.view = new WorldView(stage, quality, shipyard)
    this.bridge = new Bridge(stage.bridgeScene, shipyard, quality.shadowSize)
    this.bridge.moveInto(this.pilot.fit.hull)
    const trade = () => (this.wantsToTrade = true)
    this.hud = new Hud(this.settings.maker, { trade, join: () => this.joinBattle() })
    this.view.viewer = this.pilot.faction
    this.sound = new Sound(this.settings.sound)
    this.hud.radio.onVoice = (isUrgent) => this.sound.playRadio(isUrgent)

    const canvas = stage.renderer.domElement
    this.controls = new Controls(canvas, this.settings, {
      isFlying: () => this.phase === 'flying',
      camera: () => this.phase === 'flying' && this.rig.toggle(),
      zoom: (notches) => this.rig.zoomBy(notches),
      jump: () => this.jumpToQuest(),
      rush: () => (this.wantsToRush = true),
      map: () => this.openMap(),
      battle: () => this.joinBattle(),
      trade,
      pause: () => this.pause(),
    })
    this.rig = new CameraRig(this.controls.look, matchMedia('(prefers-reduced-motion: reduce)').matches)
    this.reader = new FrameReader(stage.camera, this.view, this.rig)
    this.hub = new Hub({
      launch: () => this.fly(true),
      restart: () => this.startOver(),
      look: (slot) => this.turntable.show(slot, this.hub.room),
      preview: (part) => this.preview(part),
      acquire: (part) => this.acquire(part),
      improve: (part) => this.improve(part),
      sell: (only) => this.sell(only),
      refine: () => this.trade(() => refine(this.pilot)),
      build: (part) => this.build(part),
      buyPlan: (part) => this.trade(() => buyPlan(this.pilot, part)),
      take: (id, hour) => this.trade(() => take(this.pilot, id, hour)),
      now: secondsNow,
      changeSide: () => this.openEnlist(),
    })
    this.enlist = new Enlist({ join: (side) => this.join(side), close: () => this.closeEnlist() })
    this.turntable = new Turntable(this.hub.stage)
    this.view.testStand.onShot = (gun) => this.sound.playGun(gun)
    this.mapScreen = new MapScreen({
      jump: (place) => this.leaveMap(place),
      close: () => this.leaveMap(null),
      look: (level, system) => {
        this.root.classList.remove('is-map-ready')
        this.mapView.show(level, system)
      },
    })
    this.pauseMenu = new PauseMenu(this.settings, {
      resume: () => this.fly(true),
      toHub: () => this.returnToCity(),
      change: (settings) => {
        saveSettings(settings)
        this.hud.setMaker(settings.maker)
        this.sound.setEnabled(settings.sound)
      },
    })
    root.append(this.hud.element, this.controls.touch.element, this.loot.element, this.hub.element, this.enlist.element, this.mapScreen.element, this.pauseMenu.element, html('div', 'blink'))
    this.enterCity()
    this.watchDevice()
  }

  start(): void {
    this.stage.renderer.setAnimationLoop((time) => this.frame(time))
  }

  private get me(): ShipState {
    const me = this.world.ships.find((ship) => ship.id === this.myId)
    if (!me) throw new Error('The player ship is missing from the world.')
    return me
  }

  private get pilot(): PilotState {
    return this.world.pilots[this.myId]
  }

  /** The rocks are the same on every visit, but everybody who lives there behaves differently. */
  private createFlight(pilot: PilotState): World {
    const world = createWorld(Math.floor(Math.random() * 2 ** 31), HOME)
    world.now = secondsNow()
    this.myId = addPlayer(world, pilot)
    return world
  }

  private setPhase(phase: Phase): void {
    this.phase = phase
    for (const name of ['docked', 'flying', 'map', 'paused'] as const) this.root.classList.toggle(`is-${name}`, phase === name)
    this.root.classList.remove('is-map-ready')
    this.sound.setFlying(phase === 'flying')
    if (phase !== 'flying') {
      this.controls.release()
      this.controls.mouse.releaseCursor()
      this.saveFile.save(this.pilot)
    }
  }

  /** `byHand` is true for a click or a tap, which is when browsers allow sound and mouse capture. */
  private fly(byHand: boolean): void {
    if (this.phase === 'flying') return
    if (byHand) {
      this.sound.unlock()
      if (this.upright.matches) this.fliesUpright = true
      if (matchMedia('(pointer: fine)').matches) void this.controls.mouse.capture()
    }
    if (this.phase === 'docked') {
      this.view.testStand.stop()
      this.bridge.moveInto(this.pilot.fit.hull)
      const position = this.view.ships.get(this.myId)?.root.position ?? new Vector3()
      this.lookAhead()
      this.rig.enterFrom(this.turntable.frame(this.stage.camera, position), LAUNCH_SECONDS)
      this.launch = 0
      this.knownOffers = offersFor(this.pilot)
      const quest = questOf(this.pilot)
      if (quest) this.hud.brief(quest, LAUNCH_SECONDS)
      if (this.newSide) this.hud.welcome(this.newSide, LAUNCH_SECONDS)
      this.newSide = null
    }
    this.setPhase('flying')
  }

  pause(): void {
    if (this.phase !== 'flying') return
    this.setPhase('paused')
    this.pauseMenu.open(this.pilot.money)
  }

  /** Straight into the battle of this hour. */
  private joinBattle(): void {
    if (this.phase !== 'flying' || !this.pilot.faction || this.me.jump) return
    const { battlefield } = frontAt(this.world.now)
    if (battlefield !== this.world.place) this.wish = battlefield
  }

  private openEnlist(): void {
    this.enlist.open(this.pilot, secondsNow())
    this.root.classList.add('is-enlisting')
  }

  private closeEnlist(): void {
    this.enlist.close()
    this.root.classList.remove('is-enlisting')
  }

  /** The ship flies on with the look of the new side, and everything that shoots at it changes color. */
  private join(side: Faction): void {
    const { pilot } = this
    if (side !== pilot.faction) {
      enlist(pilot, side)
      this.newSide = side
      this.settings.maker = side
      saveSettings(this.settings)
      this.hud.setMaker(side)
      this.view.viewer = side
      this.saveFile.save(pilot)
      this.hub.refresh()
    }
    this.closeEnlist()
    this.sound.unlock()
    this.sound.playMounted()
  }

  private jumpToQuest(): void {
    if (this.phase !== 'flying') return
    const { jump } = this.me
    // Pressed again while the drive still charges, the key calls the jump off.
    if (jump) this.wish = jump.to
    else {
      const place = questOf(this.pilot)?.goal.place
      if (place && place !== this.world.place) this.wish = place
      else this.openMap()
    }
  }

  private openMap(): void {
    if (this.phase !== 'flying' || this.me.jump || (this.me.rush && this.me.rush.phase !== 'fly')) return
    this.setPhase('map')
    const level = this.mapScreen.open({
      here: this.world.place,
      ship: systemPosition(this.world, this.me),
      questAt: questOf(this.pilot)?.goal.place ?? null,
      freighterAt: this.world.wanderer.place,
      gateIsLit: this.world.gate >= 1,
      marketAt: (place) => marketAt(this.world, place),
      now: this.world.now,
      realm: readRealm(this.pilot, this.world.now),
    })
    this.mapView.open(systemOf(this.world.place), level)
  }

  private leaveMap(place: PlaceId | null): void {
    if (this.phase !== 'map') return
    this.mapView.close()
    this.wish = place
    this.fly(true)
  }

  private enterCity(): void {
    const { me, pilot } = this
    moor(me)
    refit(me, pilot.fit, ranksOf(pilot))
    this.setPhase('docked')
    this.hub.show(pilot)
    this.turntable.show(null, this.hub.room)
    if (!this.pilot.faction) this.openEnlist()
  }

  /** The city takes over in the dark: the ship is gone from the dock and lies at its berth. */
  private dock(): void {
    if (this.docking) return
    this.docking = true
    this.root.classList.add('is-docking')
    this.sound.playMounted()
    window.setTimeout(() => {
      this.docking = false
      this.root.classList.remove('is-docking')
      // Somebody may have opened the menu in the meantime, and paused ships do not dock.
      if (this.phase === 'flying') this.enterCity()
    }, BLINK_SECONDS * 1000)
  }

  /** The ship wears the part right away, but the pilot does not own it yet. */
  private preview(part: PartId | null): void {
    this.sound.unlock()
    const { me, pilot } = this
    const isNew = part !== null && pilot.fit[slotOf(part)] !== part
    const fit = isNew ? { ...pilot.fit, [slotOf(part)]: part } : pilot.fit
    refit(me, fit, ranksOf(pilot, fit))
    this.view.testStand.stop()
    if (!isNew) return
    this.view.demonstrate(me.id, fit.hull, part, false)
    if (slotOf(part) === 'engine') this.sound.playRev()
  }

  private acquire(part: PartId): void {
    const { pilot } = this
    const { money } = pilot
    acquire(pilot, part)
    this.finishWork(part)
    if (pilot.money < money) this.sound.playMoney()
  }

  private improve(part: PartId): void {
    improve(this.pilot, part)
    this.finishWork(part)
  }

  /** The workshop hands the ship back with something new on it. */
  private finishWork(part: PartId): void {
    const { me, pilot } = this
    refit(me, pilot.fit, ranksOf(pilot))
    this.saveFile.save(pilot)
    this.hub.refresh()
    this.view.demonstrate(me.id, pilot.fit.hull, part, true)
    this.sound.playMounted()
  }

  private build(part: PartId): void {
    if (craft(this.pilot, part)) this.finishWork(part)
  }

  private sell(only?: Ore): void {
    this.trade(() => sellCargo(this.pilot, HUB_PRICES, only))
  }

  /** Whatever changes hands in the city, it is saved right away. */
  private trade(deal: () => void): void {
    this.sound.unlock()
    deal()
    this.saveFile.save(this.pilot)
    this.hub.refresh()
    this.sound.playMoney()
  }

  private returnToCity(): void {
    this.reload(this.pilot)
  }

  private startOver(): void {
    this.reload(this.saveFile.newcomer())
  }

  /** Puts a pilot into a fresh world at home. */
  private reload(pilot: PilotState): void {
    this.world = this.createFlight(pilot)
    this.view.viewer = pilot.faction
    this.stage.enter(HOME)
    this.view.clear()
    this.hud.clear()
    this.loot.hide()
    this.mapView.reset()
    this.rig.mode = 'outside'
    this.wish = null
    this.enterCity()
  }

  private watchDevice(): void {
    window.addEventListener('resize', () => {
      this.stage.resize()
      this.turntable.resize(this.hub.room)
      this.root.classList.remove('is-map-ready')
    })
    window.addEventListener('pagehide', () => this.saveFile.save(this.pilot))
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause()
    })
    // Turning the phone on its side takes off, holding it upright pauses the flight.
    this.upright.addEventListener('change', () => {
      if (this.fliesUpright) return
      if (!this.upright.matches && this.phase === 'docked' && !this.hub.isDeskOpen) this.fly(false)
      else if (this.upright.matches && this.phase === 'flying') this.pause()
    })
    // After a take-off by turning the phone, sound has to wait for the first touch. Phones count it once the finger lifts.
    window.addEventListener('pointerup', () => this.phase === 'flying' && this.sound.unlock())
  }

  private frame(time: number): void {
    const elapsed = time - this.lastTime
    this.lastTime = time
    const dt = Math.min(MAX_FRAME_SECONDS, elapsed / 1000)
    if (this.phase === 'flying') {
      this.stage.setResolutionScale(this.governor.next(elapsed))
      // The view has to be back at the ship before anything can happen to it.
      if (!this.mapView.active) this.advance(dt)
    }
    this.draw(dt)
  }

  /** A new view of the world, straight over the bow. */
  private lookAhead(): void {
    this.controls.look.face(noseOf(this.me))
    this.rig.reset()
  }

  /** Where the ship is going by itself. The view follows once the hand has come to rest. */
  private get course(): Vec3 | null {
    const { jump } = this.me
    if (!jump) return null
    return jump.phase === 'align' ? headingOf(jump) : noseOf(this.me)
  }

  private advance(dt: number): void {
    // The war runs on the clock on the wall, the same for everybody.
    this.world.now = secondsNow()
    this.controls.updateLook(this.world, this.me, this.course, dt)
    this.rig.settle(this.me, solidsOf(this.world), dt)
    this.rest += dt
    while (this.rest >= STEP_SECONDS) {
      this.rest -= STEP_SECONDS
      const order = this.autopilot?.(this.world, this.myId)
      if (order?.sight) this.controls.look.face(order.sight.direction)
      const input = order ?? this.controls.read(this.rig.sightOf(this.me))
      if (this.wish) input.jumpTo = this.wish
      if (this.wantsToTrade) input.trade = true
      if (this.wantsToRush) input.rush = true
      this.wish = null
      this.wantsToTrade = false
      this.wantsToRush = false
      this.react(stepWorld(this.world, new Map([[this.myId, input]])))
    }
    this.sinceSave += dt
    if (this.sinceSave < AUTOSAVE_SECONDS) return
    this.sinceSave = 0
    this.saveFile.save(this.pilot)
  }

  private react(events: WorldEvent[]): void {
    if (events.length === 0) return
    this.view.react(events, this.world)
    this.hud.react(events, this.world, this.myId)
    this.sound.react(events, this.world, this.myId)
    for (const event of events) {
      switch (event.type) {
        case 'shipHit':
          if (event.shipId === this.myId) this.rig.shake(event.onShield ? 0.22 : 0.4)
          break
        case 'shipDestroyed':
          // Others fight too, and most of them far away.
          this.rig.shake(event.shipId === this.myId ? 1 : 0.25 * this.nearness(event.position, BLAST_RANGE))
          break
        case 'salvoFired':
          this.rig.shake(0.34 * this.nearness(event.position, SALVO_RANGE))
          break
        case 'giantDestroyed':
        case 'novaBurst':
          this.rig.shake(0.9)
          break
        case 'raidStage':
          this.rig.shake(STAGE_SHAKES[event.stage] ?? 0)
          break
        case 'cageClosed':
          this.rig.shake(0.5)
          break
        case 'birdCracked':
        case 'shelterMelted':
          this.rig.shake(0.3)
          break
        case 'shipRespawned':
          if (event.shipId === this.myId) this.lookAhead()
          break
        case 'jumpStarted':
          // The turn takes long enough to paint the destination in detail before it comes into sight.
          this.stage.space.prepare(event.to)
          this.view.prepare(event.to)
          if (isBattlefield(event.to)) this.shipyard.prepareBattle()
          break
        case 'placeEntered':
          this.stage.enter(event.place)
          this.lookAhead()
          break
        case 'docked':
          if (event.shipId === this.myId) this.dock()
          break
        case 'rushLaunched':
          if (event.shipId === this.myId) this.rig.shake(0.5)
          break
        case 'rushStopped':
          if (event.shipId === this.myId) this.rig.shake(0.35)
          break
        case 'spoilsTaken':
          if (event.shipId === this.myId && event.part) {
            this.loot.show(event.part)
            this.hud.hold(REVEAL_SECONDS)
          }
          this.saveFile.save(this.pilot)
          break
        case 'questFinished':
        case 'cargoSold':
        case 'warPaid':
          this.saveFile.save(this.pilot)
          break
      }
    }
    this.mentionOffers()
  }

  /** 1 right here, 0 from this many meters on. */
  private nearness(point: Vec3, range: number): number {
    return Math.max(0, 1 - distance(point, this.me.position) / range)
  }

  /** The dispatcher mentions a part once, when the pilot has just earned enough for it. */
  private mentionOffers(): void {
    const news = offersFor(this.pilot).filter((part) => !this.knownOffers.includes(part))
    if (news.length === 0) return
    this.knownOffers.push(...news)
    this.hud.recommend(news[0])
  }

  private draw(elapsed: number): void {
    const { stage, view, rig, me, world, mapView } = this
    const isFrozen = this.phase === 'paused' || mapView.active
    const dt = isFrozen ? 0 : elapsed
    const alpha = this.rest / STEP_SECONDS
    this.launch = this.phase === 'docked' ? 0 : Math.min(1, this.launch + dt / LAUNCH_SECONDS)

    if (me.fit) this.turntable.hold(me.fit.hull)
    this.turntable.update(this.phase === 'docked' ? dt : 0)
    view.updateShips(world, alpha, dt)
    const ship = view.ships.get(me.id)
    if (!ship) return
    ship.showcase.turn.copy(this.turntable.turn)
    ship.showcase.amount = 1 - smooth(this.launch)

    const pace = travelPace(me)
    const depth = tunnelDepth(me.jump)
    if (this.phase === 'docked') this.turntable.frame(stage.camera, ship.root.position)
    else rig.update(stage.camera, ship, me, pace, dt)

    const isOnBridge = this.phase !== 'docked' && rig.seated && me.alive && !mapView.active
    ship.root.visible = me.alive
    copyVec(this.velocity, me.velocity).multiplyScalar(this.phase === 'docked' ? 0 : 1)
    this.locateViewer(alpha)
    stage.lookFrom(this.viewer, ship.root.position, elapsed, mapView.update(stage.camera, this.viewer, elapsed), depth)
    stage.scene.visible = !mapView.active
    this.shipyard.finishes.reflect(stage.space.mirror)
    const tunnel = this.describeTunnel(depth)
    const { girth } = HULL_VIEWS[this.pilot.fit.hull]
    view.updateSurroundings(world, alpha, dt, { position: ship.root.position, girth, heading: ship.heading, velocity: this.velocity, pace, tunnel })
    if (isOnBridge) this.bridge.update(stage.camera, stage.bridgeCamera, ship.root.position, ship.root.quaternion, stage.space.light)
    if (this.phase === 'map') this.updateMap()
    else if (this.phase !== 'docked') this.updateHud(me, dt)
    stage.render(isOnBridge, dt)
  }

  private describeTunnel(depth: number): TunnelState | null {
    const { jump } = this.me
    if (!jump || depth === 0) return null
    const way = wayBetween(jump.from, jump.to) === 'gate' ? 'gate' : 'hyperjump'
    return { depth, way, leaving: this.world.place === jump.to, ahead: this.stage.space.colorAt(jump.to) }
  }

  /** On a cruise the ship crosses the system faster than the steps of the rules could show. */
  private locateViewer(alpha: number): void {
    const { me, world } = this
    copyVec(this.viewer, systemPosition(world, me))
    if (me.rush?.phase === 'fly') {
      this.viewer.lerp(copyVec(this.lastViewer, systemPosition({ ...world, origin: world.lastOrigin }, me)), 1 - alpha)
      this.approachPlanet()
    }
    if (me.jump?.phase !== 'under way' || wayBetween(me.jump.from, me.jump.to) !== 'cruise') return
    const before = { ...me, jump: { ...me.jump, age: Math.max(0, me.jump.age - STEP_SECONDS) } }
    this.viewer.lerp(copyVec(this.lastViewer, systemPosition(world, before)), 1 - alpha)
  }

  /** A planet right ahead gets its detailed surface before it fills the view. */
  private approachPlanet(): void {
    const { origin, place } = this.world
    const near = SYSTEMS[systemOf(place)].planets.find((id) => distance(PLANETS[id].position, origin) < PLANETS[id].radius * APPROACH_RADII)
    if (near) this.stage.space.approach(near)
  }

  private updateMap(): void {
    const { camera } = this.stage
    const { mapView, root, viewer } = this
    if (!mapView.settled || root.classList.contains('is-map-ready')) return
    this.mapScreen.layOut({
      project: (point) => mapView.project(camera, viewer, point),
      sizeOf: (planet) => mapView.sizeOf(camera, viewer, planet),
    })
    root.classList.add('is-map-ready')
  }

  private updateHud(me: ShipState, dt: number): void {
    const frame = this.reader.read(this.world, me, this.pilot)
    this.hud.update(frame, dt)
    if (this.phase === 'flying') this.sound.update(frame)
    this.controls.touch.update(frame)
    this.bridge.setReadouts({
      shield: frame.shield,
      energy: frame.energy,
      speed: Math.min(1, frame.speed / specOf(me).boostSpeed + frame.cruise),
    })
  }
}

const smooth = (t: number): number => t * t * (3 - 2 * t)

const secondsNow = (): number => Date.now() / 1000
