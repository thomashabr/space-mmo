import { type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { CLANS } from '../content/encounters.ts'
import { LANDMARK_NAMES, PLACE_TEXTS } from '../content/galaxy.ts'
import { nameOfGoal, textOf } from '../content/story.ts'
import { formatDistance, formatLightYears, formatSystemDistance, SHIP_NAMES, TEXT } from '../content/strings.ts'
import { ORDER_TEXTS } from '../content/war.ts'
import { PART_TEXTS, WORKSHOP } from '../content/workshop.ts'
import type { CameraRig } from '../render/camera-rig.ts'
import { HULL_VIEWS } from '../render/ships/hulls/views.ts'
import type { WorldView } from '../render/world-view.ts'
import { PLACES } from '../sim/atlas.ts'
import { piecesLeft } from '../sim/fields.ts'
import { speedOf } from '../sim/flight.ts'
import { GIANTS } from '../sim/giant-specs.ts'
import { battleGuide, type Guide, guideOf } from '../sim/guidance.ts'
import { angleBetween, clamp, distance, sub, type Vec3 } from '../sim/math.ts'
import { isGun, isSealed, partsOf } from '../sim/mounts.ts'
import { holdOf, levelOf, loadOf } from '../sim/pilot.ts'
import { questOf } from '../sim/quests.ts'
import { refugeFor, warningFor } from '../sim/raid-warnings.ts'
import { lightYearsBetween, wayBetween } from '../sim/routes.ts'
import { isPresent, specOf } from '../sim/ships.ts'
import { areHostile } from '../sim/sides.ts'
import { progressOf } from '../sim/story.ts'
import { aimOf, eyeOf, findShip, leadPoint } from '../sim/targeting.ts'
import { distanceTo, readiness, travelPace } from '../sim/travel.ts'
import { tunnelShare } from '../sim/tunnel.ts'
import type { GiantState, JumpState, PilotState, ShipState, World } from '../sim/types.ts'
import type { CompassMark, DepositInfo, FoeMark, FriendMark, GiantInfo, GiantPart, GuideMark, GunInfo, HudFrame, Mark, QuestCard, ScreenPoint, TravelInfo } from './frame.ts'
import { type Outline, readFriends, readOffer, readStation } from './flock-reader.ts'
import { readRaid } from './raid-reader.ts'
import { readRush, readSky } from './sky-reader.ts'
import { spotAhead } from './spotter.ts'
import { readFront, readWar } from './war-reader.ts'

const ORIGIN = new Vector3()
/** Within this angle of the lead point shots are practically certain to hit. */
const ON_TARGET_ANGLE = 0.02
/** Further away pirates are only a rumor. */
const FOE_RANGE = 4200
const GIANT_RANGE = 2600
/** Meters to something so far away that only its direction matters. */
const FAR = 5000
/** Most ships are a little less high than wide. */
const FLATNESS = 0.8
/** Pixels from the edge of the screen where a mark counts as lost. */
const MARGIN = 24
/** Guns that shoot faster than this are always ready as far as the eye can tell. */
const RAPID = 0.3
const DEGREES = 180 / Math.PI

/** Measures the scene once per frame, so that HUD components only draw. */
export class FrameReader {
  private readonly camera: PerspectiveCamera
  private readonly view: WorldView
  private readonly rig: CameraRig
  private readonly point = new Vector3()
  private readonly local = new Vector3()
  private readonly ahead = new Vector3()
  private readonly turn = new Quaternion()

  constructor(camera: PerspectiveCamera, view: WorldView, rig: CameraRig) {
    this.camera = camera
    this.view = view
    this.rig = rig
  }

  read(world: World, me: ShipState, pilot: PilotState): HudFrame {
    const spec = specOf(me)
    const position = this.view.ships.get(me.id)?.root.position ?? ORIGIN
    const target = findShip(world, me.targetId)
    const lead = target ? leadPoint(me, target, spec.gun.speed) : null
    // The camera looks along the crosshair, so it never leaves the middle of the screen.
    const reticle = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
    const { level, share } = levelOf(pilot.xp)
    const foes = isPresent(me) ? this.readFoes(world, me) : []
    const friends = isPresent(me) ? this.readFriends(world, me, pilot) : []
    const guide = isPresent(me) ? this.readGuide(world, me, pilot) : null
    return {
      ship: this.locateShip(position, reticle),
      girth: this.outline(position, HULL_VIEWS[pilot.fit.hull].girth).extent.x,
      reticle,
      lead: lead ? this.project(this.point.set(lead.x, lead.y, lead.z)) : null,
      onTarget: target !== undefined && lead !== null && isOnTarget(me, target, lead),
      lock: me.lock,
      heading: this.heading,
      bearings: isPresent(me) ? this.readBearings(world, me, pilot, guide, foes, friends) : [],
      shield: me.shield / spec.shield,
      shieldPoints: Math.round(me.shield),
      hull: me.hull / spec.hull,
      energy: me.energy / spec.energy,
      speed: speedOf(me),
      pace: speedOf(me) / spec.maxSpeed,
      cruise: travelPace(me),
      gun: readGun(me, pilot),
      missiles: me.missiles,
      launcher: spec.missile?.capacity ?? 0,
      loading: spec.missile ? 1 - me.missileReload / spec.missile.reload : 0,
      boosting: me.boosting,
      exhausted: me.boostExhausted,
      stowed: loadOf(pilot.cargo),
      room: holdOf(pilot),
      heat: me.heat,
      money: pilot.money,
      xp: pilot.xp,
      level,
      levelShare: share,
      alive: me.alive,
      respawnIn: me.respawnIn,
      foes,
      friends,
      offer: readOffer(world, me, pilot),
      wanted: me.wanted,
      quest: readQuest(world, pilot),
      war: isPresent(me) ? readWar(world, me, (giant) => this.boxAround(giant)) : null,
      front: isPresent(me) ? readFront(world, me, pilot) : null,
      guide,
      travel: readTravel(world, me),
      rush: readRush(world, me),
      sky: me.alive ? readSky(world, me, (direction) => this.mark(toPoint(this.point, direction).multiplyScalar(FAR).add(this.camera.position))) : [],
      deposit: readDeposit(world, me),
      spotted: isPresent(me) ? spotAhead(world, me) : null,
      giant: isPresent(me) ? readGiant(world, me) : null,
      raid: readRaid(world, me),
      seat: this.rig.seatedness,
    }
  }

  /** Degrees by which the camera is turned away from -Z, clockwise. */
  private get heading(): number {
    const { x, z } = this.camera.getWorldDirection(this.ahead)
    return Math.atan2(x, -z) * DEGREES
  }

  /** How far to the right something is, from -180 to 180 degrees. */
  private bearingTo({ x, z }: Vec3): number {
    const { position } = this.camera
    const direction = Math.atan2(x - position.x, position.z - z) * DEGREES
    return ((direction - this.heading + 540) % 360) - 180
  }

  /** The names on the strip along the upper edge: where to go, whom to shoot, whom to save, and what stands around. */
  private readBearings(world: World, me: ShipState, pilot: PilotState, guide: GuideMark | null, foes: FoeMark[], friends: FriendMark[]): CompassMark[] {
    const marks: CompassMark[] = []
    const quest = questOf(pilot)
    if (guide && quest) {
      const isHere = guide.jumpTo === null
      marks.push({ kind: 'quest', name: isHere ? nameOfGoal(quest.goal) : guide.title, detail: isHere ? guide.title : guide.detail, bearing: guide.bearing })
    }
    const foe = foes.find(({ targeted }) => targeted) ?? foes.filter(({ mounted }) => !mounted).toSorted((a, b) => a.distance - b.distance)[0]
    if (foe) marks.push({ kind: 'foe', name: foe.name, detail: formatDistance(foe.distance), bearing: foe.bearing })
    for (const { name, detail, bearing } of friends.filter(({ inDistress }) => inDistress)) marks.push({ kind: 'friend', name, detail, bearing })
    for (const { kind, position } of PLACES[world.place].landmarks) {
      // The goal of the quest already has its mark.
      if (quest?.goal.type === 'reach' && quest.goal.place === world.place && quest.goal.landmark === kind) continue
      const name = kind === 'station' ? PLACE_TEXTS[world.place].name : LANDMARK_NAMES[kind]
      marks.push({ kind: kind === 'station' ? 'friend' : 'place', name, detail: formatDistance(distance(position, me.position)), bearing: this.bearingTo(position) })
    }
    return marks
  }

  /** On the way to the bridge the ship passes the camera and has no sensible place on screen. */
  private locateShip(position: Vector3, fallback: ScreenPoint): ScreenPoint {
    if (this.rig.seated) return fallback
    const { x, y } = this.project(this.point.copy(position))
    return { x: clamp(x, 0, window.innerWidth), y: clamp(y, 0, window.innerHeight) }
  }

  private readFoes(world: World, me: ShipState): FoeMark[] {
    return world.ships
      .filter((ship) => areHostile(me, ship) && isPresent(ship) && isWorthShowing(world, ship, me) && distance(ship.position, me.position) < FOE_RANGE)
      .map((ship) => this.markFoe(world, ship, me))
  }

  private markFoe(world: World, ship: ShipState, me: ShipState): FoeMark {
    const spec = specOf(ship)
    return {
      ...this.locate(ship),
      id: ship.id,
      name: world.bounty?.shipId === ship.id ? CLANS[world.bounty.clan].captain : SHIP_NAMES[ship.kind],
      level: ship.level,
      distance: distance(ship.position, me.position),
      shield: spec.shield > 0 ? ship.shield / spec.shield : 0,
      hull: ship.hull / spec.hull,
      targeted: ship.id === me.targetId,
      mounted: ship.mount !== null,
    }
  }

  private readFriends(world: World, me: ShipState, pilot: PilotState): FriendMark[] {
    return [
      ...readFriends(world, me, (ship) => this.locate(ship)),
      ...readStation(world, me, pilot, (position, radius) => this.outline(position, radius)),
    ]
  }

  /** Long ships only look long from the side. */
  private locate(ship: ShipState): Outline {
    const { radius, stretch, upright } = specOf(ship)
    const root = this.view.ships.get(ship.id)?.root
    const { x, y } = this.ahead
      .set(0, upright ? stretch : 0, upright ? 0 : stretch)
      .applyQuaternion(root?.quaternion ?? this.turn.copy(ship.orientation))
      .applyQuaternion(this.turn.copy(this.camera.quaternion).invert())
    return this.outline(root?.position ?? ship.position, radius + Math.abs(x), radius * FLATNESS + Math.abs(y))
  }

  /** Where something is drawn and how much of the screen it covers. */
  private outline(position: Vec3, halfWidth: number, halfHeight = halfWidth): Outline {
    toPoint(this.point, position)
    const depth = Math.max(1, this.point.distanceTo(this.camera.position))
    const pixelsPerMeter = window.innerHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * depth)
    return { ...this.mark(this.point), extent: { x: halfWidth * pixelsPerMeter, y: halfHeight * pixelsPerMeter } }
  }

  /** Around every hull sphere of a flagship. A hull this large is never fully in front of or behind the camera, so spheres behind it count for nothing. */
  private boxAround({ id, position }: GiantState): Outline {
    const view = this.view.giants.get(id)
    const root = view?.root
    if (!view || !root) return { ...this.mark(toPoint(this.point, position)), extent: { x: 0, y: 0 } }
    let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity]
    let anyAhead = false
    for (const { position: spot, radius } of GIANTS[view.kind].hull) {
      toPoint(this.point, spot).applyMatrix4(root.matrixWorld)
      this.local.copy(this.point).applyMatrix4(this.camera.matrixWorldInverse)
      if (this.local.z > -4) continue
      anyAhead = true
      const { x, y } = this.project(this.point)
      const depth = -this.local.z
      const pixels = radius * (window.innerHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * depth))
      minX = Math.min(minX, x - pixels)
      maxX = Math.max(maxX, x + pixels)
      minY = Math.min(minY, y - pixels)
      maxY = Math.max(maxY, y + pixels)
    }
    if (!anyAhead) return { ...this.mark(toPoint(this.point, root.position)), extent: { x: 0, y: 0 } }
    const x = (minX + maxX) / 2
    const y = (minY + maxY) / 2
    const onScreen = maxX > 0 && minX < window.innerWidth && maxY > 0 && minY < window.innerHeight
    const angle = Math.atan2(y - window.innerHeight / 2, x - window.innerWidth / 2) * DEGREES
    return { x, y, angle, bearing: this.bearingTo(root.position), onScreen, extent: { x: (maxX - minX) / 2, y: (maxY - minY) / 2 } }
  }

  private readGuide(world: World, me: ShipState, pilot: PilotState): GuideMark | null {
    const refuge = refugeFor(world, me)
    if (refuge) {
      return { ...this.mark(toPoint(this.point, refuge)), title: TEXT.raid.refuge, detail: formatDistance(distance(refuge, me.position)), jumpTo: null }
    }
    const quest = questOf(pilot)
    const guide = world.war ? battleGuide(world, me) : quest && guideOf(world, me, quest.goal)
    // Nothing should lure a pilot out of the shade.
    if (!guide || warningFor(world, me)?.peril === 'shaded') return null
    if ('position' in guide) toPoint(this.point, guide.position)
    // So far away that only the direction matters.
    else toPoint(this.point, guide.direction).multiplyScalar(FAR).add(this.camera.position)
    const mark = this.mark(this.point)
    // Nobody overlooks a burning bird. Once he is awake, the guide only helps to find him again.
    if (quest?.goal.type === 'raid' && world.raid && world.raid.stage !== 'asleep' && mark.onScreen) return null
    const order = world.war?.order
    return { ...mark, ...describeGuide(guide), ...(order && { detail: ORDER_TEXTS[order.kind].mark }) }
  }

  /** Where a point in space is on the screen, or in which direction it lies outside of it. Overwrites the point. */
  private mark(point: Vector3): Mark {
    this.local.copy(point).applyMatrix4(this.camera.matrixWorldInverse)
    const depth = -this.local.z
    const angle = Math.atan2(-this.local.y, this.local.x) * DEGREES
    const bearing = this.bearingTo(point)
    const { x, y } = this.project(point)
    const onScreen = depth > 0 && x > MARGIN && x < window.innerWidth - MARGIN && y > MARGIN && y < window.innerHeight - MARGIN
    return { x, y, angle, bearing, onScreen }
  }

  private project(point: Vector3): ScreenPoint {
    const projected = point.project(this.camera)
    return {
      x: (projected.x * 0.5 + 0.5) * window.innerWidth,
      y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
    }
  }
}

const toPoint = (target: Vector3, { x, y, z }: Vec3): Vector3 => target.set(x, y, z)

/** Whether a shot fired now would find its way. */
function isOnTarget(me: ShipState, target: ShipState, lead: Vec3): boolean {
  const { gun } = specOf(me)
  const range = distance(target.position, me.position)
  const width = Math.atan(specOf(target).radius / Math.max(range, 1))
  return range < gun.speed * gun.life && angleBetween(aimOf(me), sub(lead, eyeOf(me))) < Math.max(ON_TARGET_ANGLE, width)
}

/** Turrets would cover a giant in rings. Only what has to be hit next gets one, and whatever the pilot is aiming at. */
function isWorthShowing(world: World, ship: ShipState, me: ShipState): boolean {
  if (!ship.mount || ship.id === me.targetId) return true
  return !isGun(ship) && !isSealed(world, ship)
}

function readQuest(world: World, pilot: PilotState): QuestCard | null {
  const quest = questOf(pilot)
  if (!quest) return null
  const { title, goal } = textOf(quest)
  const { done, total } = progressOf(world, pilot, quest.goal)
  return { title, goal, progress: done / total, count: total > 1 ? TEXT.hud.count(done, total) : '' }
}

/** Only guns that take their time show how much of it is left. */
function readGun(me: ShipState, { fit, ranks }: PilotState): GunInfo {
  const { interval } = specOf(me).gun
  return {
    name: PART_TEXTS[fit.gun].name,
    rank: WORKSHOP.rank(ranks[fit.gun] ?? 1),
    ready: interval < RAPID ? 1 : clamp(1 - me.gunCooldown / interval, 0, 1),
  }
}

function readTravel(world: World, me: ShipState): TravelInfo | null {
  const { jump } = me
  if (!jump) return null
  const progress = jump.phase === 'align' ? readiness(me) : jump.age / jump.seconds
  return { phase: jump.phase, to: jump.to, progress, left: describeWay(world, me, jump) }
}

function describeWay(world: World, me: ShipState, jump: JumpState): string {
  const { from, to } = jump
  switch (wayBetween(from, to)) {
    case 'cruise':
      return formatSystemDistance(distanceTo(world, me, to))
    case 'hyperjump':
      return formatLightYears(lightYearsBetween(from, to) * (1 - tunnelShare(jump)))
    case 'gate':
      return TEXT.hud.gate
  }
}

function describeGuide(guide: Guide): Pick<GuideMark, 'title' | 'detail' | 'jumpTo'> {
  switch (guide.type) {
    case 'spot':
      return { title: formatDistance(guide.distance), detail: '', jumpTo: null }
    case 'gate':
      return { title: PLACE_TEXTS[guide.place].name, detail: TEXT.hud.gate, jumpTo: guide.place }
    case 'place':
      return { title: PLACE_TEXTS[guide.place].name, detail: formatSystemDistance(guide.distance), jumpTo: guide.place }
    case 'star':
      return { title: PLACE_TEXTS[guide.place].name, detail: formatLightYears(guide.distance), jumpTo: guide.place }
  }
}

function readDeposit(world: World, me: ShipState): DepositInfo | null {
  const rock = me.depositId === null ? undefined : world.rocks.find(({ id }) => id === me.depositId)
  return rock?.ore ? { ore: rock.ore, left: piecesLeft(world, rock), drilled: me.drilled } : null
}

function readGiant(world: World, me: ShipState): GiantInfo | null {
  // The panel of the battle already tells everything about a flagship.
  const giant = world.giants.find(({ position, kind, faction }) => !faction && distance(position, me.position) < GIANT_RANGE + GIANTS[kind].reach)
  if (!giant) return null
  const { guns, covers, heart } = GIANTS[giant.kind]
  const mounts: { kind: GiantPart; offset: Vec3 }[] = [
    ...guns.map(({ offset }) => ({ kind: 'gun' as const, offset })),
    ...covers.map((offset) => ({ kind: 'cover' as const, offset })),
    { kind: 'heart', offset: heart },
  ]
  // Destroyed parts leave the world, so what is missing has to be read from the design.
  const present = partsOf(world, giant.id)
  return {
    id: giant.id,
    kind: giant.kind,
    level: present[0]?.level ?? 1,
    sealed: present.some((part) => isSealed(world, part)),
    parts: mounts.map(({ kind, offset }) => {
      const part = present.find(({ mount, alive }) => alive && mount && distance(mount.offset, offset) < 0.01)
      return { kind, offset, hull: part ? part.hull / specOf(part).hull : 0, targeted: part !== undefined && part.id === me.targetId }
    }),
  }
}
