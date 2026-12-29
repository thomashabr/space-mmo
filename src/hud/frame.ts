import type { Vec3 } from '../sim/math.ts'
import type { Warning } from '../sim/raid-warnings.ts'
import type { Faction, FlotsamKind, GiantKind, JumpState, OrderKind, Ore, PlaceId, Rush, SystemId, WarStage } from '../sim/types.ts'

export interface ScreenPoint {
  x: number
  y: number
}

/** Something in space as it appears on the screen. */
export interface Mark extends ScreenPoint {
  onScreen: boolean
  /** Direction from the middle of the screen, clockwise from the right, in degrees. */
  angle: number
  /** Degrees to the right of where the pilot is looking, -180..180. */
  bearing: number
}

export interface FoeMark extends Mark {
  id: number
  name: string
  level: number
  /** Half its width and height on the screen, in pixels. */
  extent: ScreenPoint
  distance: number
  shield: number
  hull: number
  targeted: boolean
  /** Bolted to a giant. The chart of the giant warns about these, the ring around the ship does not. */
  mounted: boolean
}

/** A ship of the Flock, or one of our own fleet. */
export interface FriendMark extends Mark {
  id: number
  /** Warships only carry a small arrow, because there are so many of them. */
  isWarship: boolean
  name: string
  detail: string
  /** Half its width and height on the screen, in pixels. */
  extent: ScreenPoint
  isNear: boolean
  /** Somebody is after it. */
  inDistress: boolean
  /** What is left of its shield and hull together, 0..1. */
  health: number
}

/** What the key for trading does right now: sell the cargo to somebody nearby, or dock at the city. */
export interface OfferInfo {
  buyer: string
  detail: string
  lines: { ore: Ore; amount: number; price: number; isShort: boolean }[]
  action: string
  /** Carats, null where no money changes hands. */
  sum: number | null
}

/** The way to the goal of the current quest. */
export interface GuideMark extends Mark {
  title: string
  detail: string
  /** Set when the goal lies elsewhere. */
  jumpTo: PlaceId | null
}

export interface QuestCard {
  title: string
  goal: string
  /** 0..1 */
  progress: number
  /** For example "7 of 12", empty when there is nothing to count. */
  count: string
}

/** Something worth knowing the direction of, for the strip along the upper edge. */
export interface CompassMark {
  kind: 'quest' | 'foe' | 'friend' | 'place'
  name: string
  detail: string
  /** Degrees to the right of where the pilot is looking, -180..180. */
  bearing: number
}

export interface GunInfo {
  name: string
  /** A Roman numeral, empty for a gun straight from the shop. */
  rank: string
  /** 0 right after a shot, 1 once the next one is possible. */
  ready: number
}

export interface TravelInfo {
  phase: JumpState['phase']
  to: PlaceId
  /** How far the nose is with turning, or the ship with the way, 0..1. */
  progress: number
  /** The rest of the way in words, because kilometers and light years do not share a scale. */
  left: string
}

/** Flight without a goal. */
export interface RushInfo {
  phase: Rush['phase']
  /** 0..1 */
  charge: number
  /** Kilometers per second. */
  speed: number
  /** The same as a share of the most that is possible here. */
  pace: number
  /** What the sensors have picked up, null as long as there is nothing. */
  signal: string | null
}

/** A planet or a place far away. */
export interface SkyMark extends Mark {
  id: string
  kind: 'planet' | 'place' | 'station'
  name: string
  detail: string
}

export interface DepositInfo {
  ore: Ore
  /** Pieces left in the rock. */
  left: number
  /** How far the beam is with the next one. */
  drilled: number
}

export type GiantPart = 'gun' | 'cover' | 'heart'

export interface GiantInfo {
  id: number
  kind: GiantKind
  level: number
  sealed: boolean
  /** Every part it was built with, in the same order each time. Destroyed ones have no hull left. */
  parts: { kind: GiantPart; offset: Vec3; hull: number; targeted: boolean }[]
}

/** The three fights with the Firebird, one after another. */
export const RAID_PHASES = ['feathers', 'furnace', 'reborn'] as const

export interface RaidInfo {
  level: number
  /** Index of the fight that is on or comes next. Equal to their number once he is beaten. */
  phase: number
  /** What is left of each burning eye, the ones on his right wing first. */
  eyes: { hull: number; targeted: boolean }[]
  /** What is left of his heart, null as long as nobody can get at it. */
  furnace: number | null
  /** What is left of him after his rebirth, or how far he has come back to life. */
  reborn: number
  warning: Warning | null
}

export interface SideInfo {
  faction: Faction
  score: number
  /** How close it is to breaking the line of the others, 0..1. */
  share: number
}

/** The flagship everybody would like to see burning. */
export interface FlagshipMark extends Mark {
  name: string
  level: number
  /** Half its width and height on the screen, in pixels. */
  extent: ScreenPoint
  distance: number
  /** What is still missing until its shield breaks. */
  shield: number
  hull: number
  /** Projectors that still protect its reactor. */
  covers: number
}

/** What the commander wants right now. */
export interface OrderInfo {
  kind: OrderKind
  /** Seconds. */
  left: number
  /** How many of the ships it is about are still there, and how many there were. */
  count: number
  total: number
}

/** A battle for a system, seen from the side of the pilot. */
export interface WarInfo {
  system: SystemId
  stage: WarStage
  side: Faction
  /** Seconds until the fight is decided, or until the beaten flagship gets away. */
  left: number
  ours: SideInfo
  theirs: SideInfo
  order: OrderInfo | null
  /** The name of their flagship. */
  prey: string
  /** Whether it is breaking up already. */
  isFalling: boolean
  /** Null once nothing can be shot at any more. */
  flagship: FlagshipMark | null
}

/** A battle somewhere else that waits for the pilot. */
export interface FrontInfo {
  place: PlaceId
  /** Every hour has its own battle, so this tells them apart. */
  hour: number
  side: Faction
  /** Seconds until the war moves on. */
  left: number
}

/** Everything the HUD shows, already measured in pixels and fractions. */
export interface HudFrame {
  ship: ScreenPoint
  /** Radius of the own ship on screen, in pixels. */
  girth: number
  reticle: ScreenPoint
  lead: ScreenPoint | null
  onTarget: boolean
  lock: number
  /** Degrees by which the pilot looks away from the north of the galaxy. */
  heading: number
  /** The most important ones first. */
  bearings: CompassMark[]
  shield: number
  /** The same in points, for those who like to count. */
  shieldPoints: number
  hull: number
  energy: number
  speed: number
  /** 0 standing, 1 full throttle, above 1 boosting. */
  pace: number
  /** 0 in normal flight, 1 in the middle of a jump. */
  cruise: number
  gun: GunInfo
  missiles: number
  /** How many missiles fit in the launcher. */
  launcher: number
  /** Progress of the missile being loaded. */
  loading: number
  boosting: boolean
  exhausted: boolean
  /** Pieces in the hold, and how many of them fit. */
  stowed: number
  room: number
  heat: number
  money: number
  xp: number
  level: number
  /** Way to the next level. */
  levelShare: number
  alive: boolean
  respawnIn: number
  foes: FoeMark[]
  friends: FriendMark[]
  offer: OfferInfo | null
  /** Seconds for which the Flock is still after the pilot. */
  wanted: number
  quest: QuestCard | null
  guide: GuideMark | null
  travel: TravelInfo | null
  rush: RushInfo | null
  sky: SkyMark[]
  deposit: DepositInfo | null
  /** What floats in front of the crosshair. */
  spotted: FlotsamKind | null
  giant: GiantInfo | null
  raid: RaidInfo | null
  war: WarInfo | null
  front: FrontInfo | null
  /** 0 outside, 1 on the bridge. */
  seat: number
}
