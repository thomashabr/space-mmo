import './map.css'
import { FLOCK } from '../content/flock.ts'
import { PLACE_TEXTS, PLANET_NAMES, SYSTEM_TEXTS } from '../content/galaxy.ts'
import { ORE_COLORS, SYSTEM_LOOKS } from '../content/looks.ts'
import { ITEM_NAMES } from '../content/story.ts'
import { formatLightYears, formatSystemDistance, formatWait, GIANT_NAMES, TEXT } from '../content/strings.ts'
import { SIDES } from '../content/war.ts'
import { battleSign } from '../hud/battle-sign.ts'
import { flockSign } from '../hud/friend-marks.ts'
import { questSign } from '../hud/guide-marker.ts'
import { html, path, svg } from '../hud/svg.ts'
import type { MapLevel } from '../render/map-view.ts'
import { isOpen, lightYears, PLACE_IDS, PLACES, PLANETS, SYSTEM_IDS, SYSTEMS, systemOf } from '../sim/atlas.ts'
import type { Market } from '../sim/market.ts'
import { distance, type Vec3, vec3 } from '../sim/math.ts'
import { isGated, nextStop, wayBetween } from '../sim/routes.ts'
import { ORES } from '../sim/shop.ts'
import type { Faction, NamedPlace, PlaceId, PlanetId, SystemId } from '../sim/types.ts'
import { CAPITALS, isBattlefield, isDeserted, untilBattle } from '../sim/war.ts'
import { placeLabels } from './label-layout.ts'
import type { Realm } from './realm.ts'
import { sideMark } from './side-mark.ts'

export interface MapState {
  here: PlaceId
  /** Position of the ship in kilometers from the star. */
  ship: Vec3
  questAt: PlaceId | null
  freighterAt: PlaceId | null
  /** Whether the gate in the harbor can be used. */
  gateIsLit: boolean
  /** What the station of a place pays, null where there is none. */
  marketAt: (place: PlaceId) => Market | null
  /** Seconds of the clock everybody shares. */
  now: number
  /** Null as long as the pilot has no side. */
  realm: Realm | null
}

/** How the map gets from the system or the galaxy to the screen. */
export interface Projection {
  project: (point: Vec3) => Point
  sizeOf: (planet: PlanetId) => number
}

export interface MapActions {
  jump: (place: PlaceId) => void
  /** Moves the view. Names stay hidden until it has come to rest and `layOut` is called again. */
  look: (level: MapLevel, system: SystemId) => void
  close: () => void
}

const ORBIT_POINTS = 220
const COURSE_POINTS = 60
/** Pixels between a line and the disc of a planet. */
const GAP = 9
/** Pixels around a star that stay free of lines. */
const STAR_DISC = 26
/** Radius of the ring around a star of the galaxy in pixels. */
const STAR_RING = 15
/** Pixels between names and the edge of the screen. */
const EDGE = 12
/** Turns of a wheel or strokes on a trackpad that belong together, in milliseconds. */
const WHEEL_PAUSE = 500

const CENTER = vec3()

/** A place without a planet stands for itself, every other one hides behind the larger disc of its planet. */
const spotOf = (place: PlaceId): Vec3 => {
  const { planet, position } = PLACES[place]
  return planet ? PLANETS[planet].position : position
}

const isStation = (place: PlaceId): boolean => PLACES[place].market !== null

interface Point {
  x: number
  y: number
}

interface Disc extends Point {
  radius: number
}

/** What is written below the name of a pin. */
interface PinState {
  isHere: boolean
  hasQuest: boolean
  hasFreighter: boolean
  hasStation: boolean
  hasBattle: boolean
  owner: Faction | null
}

interface Pin {
  element: HTMLButtonElement
  words: HTMLElement
  tags: HTMLElement
}

/** A pin and the ring it draws. `reach` is where its name may begin. */
interface PinPlace extends Point {
  pin: Pin
  radius: number
  reach: number
}

/** What a card says about a place or about a whole system. */
interface CardContent {
  name: string
  detail: string
  facts: { label: string; value: string | Node; color?: string }[]
  market?: Market | null
  hasBattle: boolean
  /** Whether a place is part of what the card is about. */
  holds: (place: PlaceId | null) => boolean
}

/** Names, orbits and the course, laid over a system or the galaxy seen from above. */
export class MapScreen {
  readonly element: HTMLElement
  private readonly orbits = path('map__orbits')
  private readonly course = path('map__course')
  private readonly title = html('h2', 'map__title')
  private readonly zoom = html('button', 'quiet map__zoom')
  private readonly places: Record<NamedPlace, Pin>
  private readonly systems: Record<SystemId, Pin>
  private readonly head = html('div', 'map__head', this.title, this.zoom)
  private readonly card = html('div', 'map__card')
  private readonly close = html('button', 'quiet map__close', TEXT.map.close)
  private readonly actions: MapActions
  private state: MapState | null = null
  private projection: Projection | null = null
  private discs: Disc[] = []
  private level: MapLevel = 'system'
  private place: NamedPlace = 'harbor'
  private system: SystemId = 'jewelbox'
  private lastWheel = 0

  constructor(actions: MapActions) {
    this.actions = actions
    this.places = this.createPins(PLACE_IDS, (id) => PLACE_TEXTS[id].name, (id) => this.selectPlace(id), () => this.jump())
    this.systems = this.createPins(SYSTEM_IDS, (id) => SYSTEM_TEXTS[id].name, (id) => this.selectSystem(id), () => this.enter())
    for (const id of SYSTEM_IDS) this.systems[id].element.classList.toggle('pin--hole', SYSTEM_LOOKS[id].special === 'hole')
    this.close.type = this.zoom.type = 'button'
    this.close.addEventListener('click', actions.close)
    this.zoom.addEventListener('click', () => (this.level === 'galaxy' ? this.enter(systemOf(this.here)) : this.leave()))
    this.element = html(
      'section',
      'map',
      svg('svg', { class: 'map__lines', 'aria-hidden': 'true' }, this.orbits, this.course),
      this.head,
      ...[...Object.values(this.places), ...Object.values(this.systems)].map(({ element }) => element),
      this.card,
      this.close,
    )
    window.addEventListener('keydown', (event) => this.handleKey(event))
    this.element.addEventListener('wheel', (event) => this.handleWheel(event), { passive: true })
  }

  private get here(): PlaceId {
    return this.state?.here ?? 'harbor'
  }

  private createPins<Id extends string>(ids: readonly Id[], nameOf: (id: Id) => string, select: (id: Id) => void, act: () => void): Record<Id, Pin> {
    const entries = ids.map((id) => {
      const tags = html('span', 'pin__tags')
      const words = html('span', 'pin__words', html('b', 'pin__name', nameOf(id)), tags)
      const element = html('button', 'pin', html('i', 'pin__ring'), words)
      element.type = 'button'
      element.addEventListener('click', () => select(id))
      element.addEventListener('dblclick', act)
      return [id, { element, words, tags }] as const
    })
    return Object.fromEntries(entries) as Record<Id, Pin>
  }

  /** The quest is what most people open the map for, so it comes selected. Returns the level on which it can be seen. */
  open(state: MapState): MapLevel {
    this.state = state
    const { here, questAt, freighterAt, realm } = state
    const goal = [questAt, here].find((place) => place !== null && !isOpen(place) && place !== here) ?? here
    const home = systemOf(here)
    this.tag(this.places, (id) => ({
      isHere: id === here,
      hasQuest: id === questAt,
      hasFreighter: id === freighterAt,
      hasStation: isStation(id),
      hasBattle: id === realm?.front.battlefield,
      // On the map of a system everything belongs to the same side.
      owner: null,
    }))
    this.tag(this.systems, (id) => ({
      isHere: id === home,
      hasQuest: questAt !== null && id === systemOf(questAt),
      hasFreighter: freighterAt !== null && id === systemOf(freighterAt),
      hasStation: SYSTEMS[id].places.some(isStation),
      hasBattle: id === realm?.front.system,
      owner: realm?.owners[id] ?? null,
    }))
    this.system = systemOf(goal)
    this.place = isOpen(goal) ? SYSTEMS[home].places[0] : goal
    this.level = this.system === home ? 'system' : 'galaxy'
    this.refresh()
    return this.level
  }

  private tag<Id extends string>(pins: Record<Id, Pin>, describe: (id: Id) => PinState): void {
    for (const id of Object.keys(pins) as Id[]) {
      const { element, tags } = pins[id]
      const { isHere, hasQuest, hasFreighter, hasStation, hasBattle, owner } = describe(id)
      element.classList.toggle('is-here', isHere)
      element.classList.toggle('is-front', hasBattle)
      element.dataset.owner = this.relationTo(owner)
      tags.replaceChildren(
        ...(owner ? [sideMark(owner)] : []),
        ...(hasBattle ? [battleSign('pin__battle')] : []),
        ...(hasQuest ? [questSign('pin__quest')] : []),
        ...(hasStation ? [flockSign('pin__station')] : []),
        ...(isHere ? [html('span', '', TEXT.map.here)] : []),
        ...(hasFreighter ? [html('span', 'pin__giant', GIANT_NAMES.marabou)] : []),
      )
    }
  }

  /** Systems are friendly or not. Which of the two factions that is depends on who looks at the map. */
  private relationTo(owner: Faction | null): 'ours' | 'theirs' | 'nobody' {
    if (!owner) return 'nobody'
    return owner === this.state?.realm?.side ? 'ours' : 'theirs'
  }

  /** Nobody finds a battlefield without a battle, unless they are still there. */
  private isOnMap(place: PlaceId): boolean {
    if (place === this.here) return true
    const { state } = this
    return state?.realm ? !isDeserted(place, state.now) : !isBattlefield(place)
  }

  private placesOf(system: SystemId): NamedPlace[] {
    return SYSTEMS[system].places.filter((place) => this.isOnMap(place))
  }

  /** Dives into a system. */
  private enter(system = this.system): void {
    this.system = system
    const { here, questAt } = this.state ?? {}
    const { places } = SYSTEMS[system]
    this.place = places.find((place) => place === this.place) ?? places.find((place) => place === questAt) ?? places.find((place) => place === here) ?? places[0]
    this.show('system')
  }

  /** Draws back until the star is one of many. */
  private leave(): void {
    this.show('galaxy')
  }

  private show(level: MapLevel): void {
    this.level = level
    this.projection = null
    this.actions.look(level, this.system)
    this.refresh()
  }

  private refresh(): void {
    const isGalaxy = this.level === 'galaxy'
    this.element.classList.toggle('is-galaxy', isGalaxy)
    this.title.textContent = isGalaxy ? TEXT.map.galaxy : SYSTEM_TEXTS[this.system].name
    this.zoom.textContent = isGalaxy ? TEXT.map.system(SYSTEM_TEXTS[systemOf(this.here)].name) : TEXT.map.galaxy
    for (const id of PLACE_IDS) this.places[id].element.hidden = isGalaxy || systemOf(id) !== this.system || !this.isOnMap(id)
    for (const id of SYSTEM_IDS) this.systems[id].element.hidden = !isGalaxy
    if (isGalaxy) this.selectSystem(this.system)
    else this.selectPlace(this.place)
  }

  /** Call whenever the view has come to rest or the window has changed. */
  layOut(projection: Projection): void {
    this.projection = projection
    if (this.level === 'galaxy') this.layOutGalaxy(projection)
    else this.layOutSystem(projection)
    this.drawCourse()
  }

  private layOutGalaxy({ project }: Projection): void {
    this.discs = SYSTEM_IDS.map((id) => ({ ...project(SYSTEMS[id].position), radius: STAR_RING + GAP }))
    this.orbits.setAttribute('d', '')
    this.placePins(SYSTEM_IDS.map((id, i) => ({ pin: this.systems[id], x: this.discs[i].x, y: this.discs[i].y, radius: STAR_RING, reach: STAR_RING })))
  }

  private layOutSystem({ project, sizeOf }: Projection): void {
    const { planets } = SYSTEMS[this.system]
    this.discs = planets.map((id) => ({ ...project(PLANETS[id].position), radius: sizeOf(id) + GAP }))
    this.discs.push({ ...project(CENTER), radius: STAR_DISC })
    this.orbits.setAttribute('d', planets.map((id) => lineAround(this.discs, orbitOf(PLANETS[id].position).map(project))).join(''))
    this.placePins(
      this.placesOf(this.system).map((place) => {
        const { planet } = PLACES[place]
        const radius = planet ? sizeOf(planet) + 7 : 13
        // Words keep clear of the rings of a planet too.
        const { ring } = planet ? PLANETS[planet] : { ring: null }
        const { x, y } = project(spotOf(place))
        return { pin: this.places[place], x, y, radius, reach: radius * (ring ? ring.outer * 0.92 : 1) }
      }),
    )
  }

  /** Rings lie where things are, names go wherever there is room. */
  private placePins(places: readonly PinPlace[]): void {
    const labels = placeLabels(
      places.map(({ pin: { words }, x, y, radius, reach }) => ({ x, y, radius, reach, width: words.offsetWidth, height: words.offsetHeight })),
      { left: EDGE, top: EDGE, right: window.innerWidth - EDGE, bottom: window.innerHeight - EDGE },
      [this.card, this.head, this.close].map((element) => element.getBoundingClientRect()),
    )
    for (const [i, { pin, x, y, radius }] of places.entries()) {
      const { element, words } = pin
      const { side, box } = labels[i]
      element.dataset.side = side
      element.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
      element.style.setProperty('--size', `${radius.toFixed(1)}px`)
      words.style.transform = `translate(${(box.left - x).toFixed(1)}px,${(box.top - y).toFixed(1)}px)`
    }
  }

  private selectPlace(place: NamedPlace): void {
    this.place = place
    press(this.places, place)
    const { field, danger, guards, giant, planet, position } = PLACES[place]
    const hasBattle = place === this.state?.realm?.front.battlefield
    this.fillCard({
      ...PLACE_TEXTS[place],
      facts: [
        ...(planet ? [{ label: TEXT.map.planet, value: PLANET_NAMES[planet] }] : []),
        ...(field ? [{ label: TEXT.map.find, value: ITEM_NAMES[field.ore], color: ORE_COLORS[field.ore] }] : []),
        ...(hasBattle ? [] : [{ label: this.enemiesIn(systemOf(place)), value: guards.length > 0 || giant ? TEXT.map.dangerLevel(danger) : isStation(place) ? TEXT.map.raids : TEXT.map.calm }]),
        ...(place === this.here ? [] : [{ label: TEXT.map.distance, value: this.wayTo(systemOf(place), position) }]),
      ],
      market: this.state?.marketAt(place),
      hasBattle,
      holds: (other) => other === place,
    })
  }

  private selectSystem(system: SystemId): void {
    this.system = system
    press(this.systems, system)
    const { places, planets } = SYSTEMS[system]
    const realm = this.state?.realm
    const owner = realm?.owners[system]
    const wait = realm && untilBattle(system, this.state?.now ?? 0)
    const levels = places.filter((id) => PLACES[id].guards.length > 0 || PLACES[id].giant).map((id) => PLACES[id].danger)
    const names = planets.map((id) => PLANET_NAMES[id]).join(', ')
    const stations = places.filter(isStation).map((id) => PLACE_TEXTS[id].name).join(', ')
    const isHome = system === systemOf(this.here)
    this.fillCard({
      ...SYSTEM_TEXTS[system],
      facts: [
        ...(owner ? [{ label: CAPITALS[owner] === system ? TEXT.map.home : TEXT.map.owner, value: html('span', `map__owner map__owner--${this.relationTo(owner)}`, sideMark(owner), SIDES[owner].name) }] : []),
        ...(wait ? [{ label: TEXT.map.nextBattle, value: formatWait(wait) }] : []),
        ...(names ? [{ label: TEXT.map.planets, value: names }] : []),
        ...(stations ? [{ label: TEXT.map.station, value: stations }] : []),
        ...(names ? [{ label: this.enemiesIn(system), value: levels.length > 0 ? TEXT.map.dangerLevels(Math.min(...levels), Math.max(...levels)) : TEXT.map.calm }] : []),
        ...(isHome ? [] : [{ label: TEXT.map.distance, value: this.wayTo(system) }]),
      ],
      hasBattle: system === realm?.front.system,
      holds: (place) => place !== null && systemOf(place) === system,
    })
  }

  /** Who gives trouble there: pirates, or the navy of the other side. */
  private enemiesIn(system: SystemId): string {
    const owner = this.state?.realm?.owners[system] ?? null
    return owner && this.relationTo(owner) === 'theirs' ? TEXT.map.navy(SIDES[owner].name) : TEXT.map.danger
  }

  private wayTo(system: SystemId, position?: Vec3): string {
    const home = systemOf(this.here)
    if (system === home && position && this.state) return formatSystemDistance(distance(this.state.ship, position))
    return formatLightYears(lightYears(home, system))
  }

  /** Where the button of the card leads, null where there is nothing to do. */
  private get goal(): PlaceId | null {
    const { here, state } = this
    if (this.level === 'system') return this.place === here || !this.isReachable(this.place) ? null : this.place
    if (this.system === systemOf(here)) return null
    const { questAt, realm } = state ?? {}
    const battlefield = realm?.isOpen && realm.front.system === this.system ? realm.front.battlefield : null
    const place = questAt && systemOf(questAt) === this.system ? questAt : (battlefield ?? SYSTEMS[this.system].places[0])
    return this.isReachable(place) ? place : null
  }

  /** Behind a dark gate there is no way at all. */
  private isReachable(place: PlaceId): boolean {
    return !isGated(systemOf(place)) || this.state?.gateIsLit === true
  }

  private jump(): void {
    const { goal } = this
    if (goal) this.actions.jump(goal)
  }

  private fillCard({ name, detail, facts, market, hasBattle, holds }: CardContent): void {
    if (!this.state) return
    const { here, questAt, freighterAt, realm } = this.state
    const { goal, level, system } = this
    const isSealed = isGated(system) && system !== systemOf(here)
    const buttons = html('div', 'map__buttons')
    if (goal) buttons.append(createButton('action', goal === realm?.front.battlefield ? TEXT.map.join : labelFor(here, goal), () => this.jump()))
    if (level === 'galaxy') buttons.append(createButton(goal ? 'quiet' : 'action', TEXT.map.enter, () => this.enter()))
    this.card.replaceChildren(
      html('h3', 'map__name', name),
      html('p', 'map__detail', detail),
      ...(hasBattle && realm ? [html('p', 'map__note map__battle', battleSign('map__blades'), realm.isOpen ? TEXT.map.battle(Math.ceil(realm.front.left / 60)) : TEXT.map.battleWon)] : []),
      ...(holds(questAt) ? [note(TEXT.map.quest, 'map__note--quest')] : []),
      ...(holds(freighterAt) ? [note(TEXT.map.freighter, 'map__note--giant')] : []),
      ...(market ? [createPrices(market)] : []),
      createFacts(facts),
      ...(isSealed ? [note(this.state.gateIsLit ? TEXT.map.throughGate : TEXT.map.sealed)] : []),
      ...(holds(here) ? [note(TEXT.map.here)] : []),
      buttons,
    )
    // A longer card may reach the names beside it.
    if (this.projection) this.layOut(this.projection)
  }

  /** An arc from the ship to the selected place, bent like the way the ship will really take. */
  private drawCourse(): void {
    const { projection, here, level, state } = this
    this.course.setAttribute('d', '')
    if (!projection || !state) return
    const { ship } = state
    const isGalaxy = level === 'galaxy'
    if (isGalaxy ? this.system === systemOf(here) : this.place === here || this.system !== systemOf(here)) return
    const from = projection.project(isGalaxy ? SYSTEMS[systemOf(here)].position : isOpen(here) ? ship : spotOf(here))
    const to = projection.project(isGalaxy ? SYSTEMS[this.system].position : spotOf(this.place))
    // Between stars there is nothing to go around.
    const bend = isGalaxy ? 0 : Math.hypot(to.x - from.x, to.y - from.y) * 0.32
    const points = Array.from({ length: COURSE_POINTS + 1 }, (_, i) => {
      const t = i / COURSE_POINTS
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - bend * t * (1 - t) }
    })
    this.course.setAttribute('d', lineAround(this.discs, points))
  }

  private handleKey(event: KeyboardEvent): void {
    // Hidden maps do not listen, and the press that has just opened the map must not close it again.
    if (!document.body.classList.contains('is-map') || event.defaultPrevented || event.repeat) return
    const { code, target } = event
    if (code === 'Escape' || code === 'KeyM') this.actions.close()
    else if (code === 'KeyJ' || (code === 'Enter' && !(target instanceof HTMLButtonElement))) this.jump()
    else if (code === 'KeyG') this.toggleLevel()
    else if (code === 'ArrowRight' || code === 'ArrowLeft') this.step(code === 'ArrowRight' ? 1 : -1)
    else return
    event.preventDefault()
  }

  private toggleLevel(): void {
    if (this.level === 'galaxy') this.enter()
    else this.leave()
  }

  /** Rolling away from a system shows the galaxy, rolling closer leads back in. */
  private handleWheel({ deltaY, timeStamp }: WheelEvent): void {
    const isNew = timeStamp - this.lastWheel > WHEEL_PAUSE
    this.lastWheel = timeStamp
    if (!isNew || !this.projection) return
    if (deltaY > 0 && this.level === 'system') this.leave()
    else if (deltaY < 0 && this.level === 'galaxy') this.enter()
  }

  /** Walks through everything on the map from left to right as it lies on the screen. */
  private step(by: 1 | -1): void {
    const { projection } = this
    if (!projection) return
    if (this.level === 'galaxy') this.selectSystem(neighbor(SYSTEM_IDS, this.system, by, (id) => projection.project(SYSTEMS[id].position).x))
    else this.selectPlace(neighbor(this.placesOf(this.system), this.place, by, (id) => projection.project(spotOf(id)).x))
  }
}

const labelFor = (here: PlaceId, goal: PlaceId): string => {
  const way = wayBetween(here, nextStop(here, goal))
  return { cruise: TEXT.map.jump, hyperjump: TEXT.map.hyperjump, gate: TEXT.map.fly }[way]
}

/** The price list of a station. What it has run short of stands out, because it is worth a detour. */
function createPrices({ prices, shortage }: Market): HTMLElement {
  const list = html(
    'dl',
    'map__prices',
    ...ORES.map((ore) => {
      const price = html('div', ore === shortage ? 'is-short' : '', html('dt', '', ITEM_NAMES[ore]), html('dd', '', String(prices[ore])))
      price.style.setProperty('--ore', ORE_COLORS[ore])
      return price
    }),
  )
  list.setAttribute('aria-label', TEXT.map.prices)
  return html('div', 'map__market', flockSign('map__sign'), list, html('p', 'map__need', FLOCK.shortOf(shortage)))
}

const note = (text: string, className = ''): HTMLElement => html('p', `map__note ${className}`, text)

function createButton(className: string, label: string, act: () => void): HTMLButtonElement {
  const button = html('button', className, html('span', 'action__label', label), html('span', 'action__value'))
  button.type = 'button'
  button.addEventListener('click', act)
  return button
}

function createFacts(facts: CardContent['facts']): HTMLElement {
  return html(
    'dl',
    'map__facts',
    ...facts.map(({ label, value, color }) => {
      const text = html('dd', '', value)
      if (color) text.style.setProperty('color', color)
      return html('div', '', html('dt', '', label), text)
    }),
  )
}

function press<Id extends string>(pins: Record<Id, Pin>, selected: Id): void {
  for (const id of Object.keys(pins) as Id[]) pins[id].element.setAttribute('aria-pressed', String(id === selected))
}

function neighbor<Id>(ids: readonly Id[], from: Id, by: 1 | -1, across: (id: Id) => number): Id {
  const order = ids.toSorted((a, b) => across(a) - across(b))
  return order[(order.indexOf(from) + by + order.length) % order.length]
}

/** A circle around the star through a planet. The height of the planet above the plane swings along. */
const orbitOf = ({ x, y, z }: Vec3): Vec3[] =>
  Array.from({ length: ORBIT_POINTS + 1 }, (_, i) => {
    const angle = (i / ORBIT_POINTS) * Math.PI * 2
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    return { x: x * cos - z * sin, y: y * cos, z: x * sin + z * cos }
  })

/** Draws a line through the points that breaks wherever a disc would cover it. */
function lineAround(discs: readonly Disc[], points: readonly Point[]): string {
  let d = ''
  let drawing = false
  for (const { x, y } of points) {
    const covered = discs.some((disc) => Math.hypot(disc.x - x, disc.y - y) < disc.radius)
    if (!covered) d += `${drawing ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
    drawing = !covered
  }
  return d
}
