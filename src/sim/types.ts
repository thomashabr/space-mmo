// Everything here is plain data. The whole world can be serialized and sent
// from a server as it is.

import type { Quat, Vec3 } from './math.ts'

/** The Flock are traders and those who look after them. The navy are the fleets of both factions. */
export type Team = 'player' | 'pirate' | 'flock' | 'navy'
/** The two powers at war. */
export type Faction = 'vela' | 'mara'
/** What a pilot can own. */
export type HullId = 'ironclad' | 'saturn' | 'obelisk' | 'kraken'
/** Ships that fly on their own. */
export type FlyingKind = HullId | PirateKind | 'phoenix' | 'ember' | TraderKind | 'kestrel' | WarshipKind
export type PirateKind = 'vulture' | 'condor'
export type TraderKind = 'pelican' | 'magpie'
/** A frigate and a heavy ship of Vela, then the same of Mara. */
export type WarshipKind = 'lancet' | 'spinnaker' | 'cleaver' | 'anvil'
/** Parts of a giant or of a boss. They aim, get hit and blow up like ships, they only cannot fly away. */
export type MountedKind = GiantPartKind | 'feather' | 'furnace'
/** Guns, whatever keeps the heart safe, and the heart itself. The larger ones belong to flagships. */
export type GiantPartKind = 'turret' | 'generator' | 'heart' | 'battery' | 'projector' | 'reactor'
export type ShipKind = FlyingKind | MountedKind
export type GiantKind = 'bonebreaker' | 'marabou' | FlagshipKind
/** More than a kilometer long, one for each faction. */
export type FlagshipKind = 'meridian' | 'hunger'
export type LandmarkKind = 'station' | 'gate' | 'wreck'

export type SystemId = 'jewelbox' | 'campfire' | 'nursery' | 'lighthouse' | 'duet' | 'metronome' | 'maw'

/** One line for each system, in the same order. */
export type PlanetId =
  | ('obsidian' | 'jade' | 'carnelian' | 'amber' | 'opal')
  | ('cinder' | 'kettle' | 'flint')
  | ('marble' | 'rattle')
  | ('driftwood' | 'skerry' | 'foghorn')
  | ('alto' | 'basso')
  | ('tick' | 'tock')

export type PlaceId =
  | ('harbor' | 'belt' | 'rings' | 'forge' | 'edge' | 'nest')
  | ('teahouse' | 'shore' | 'quarry' | 'tinderbox')
  | ('sandbox' | 'rattlerings')
  | ('reef' | 'fogbank' | 'driftfield')
  | ('stage' | 'pit' | 'crescendo')
  | ('downbeat' | 'silence' | 'offbeat')
  | 'graveyard'

export type Ore = 'iron' | 'ice' | 'glass' | 'crystal'
/** One of a kind. Relics take no room and are never lost. */
export type Relic = 'core' | 'spark'
export type Item = Ore | Relic
export type Cargo = Record<Item, number>
/** Taken out of wrecks. The workshop makes parts better with it, so it takes no room and is never lost either. */
export type Salvage = 'scrap' | 'coil' | 'seed'
export type Stock = Record<Salvage, number>
/** Everything that can fly out of something that breaks. */
export type Loot = Item | Salvage | 'carats' | 'xp'

/** Guns are named after storms, engines after winds. */
export type GunId = 'hail' | 'cloudburst' | 'thunder' | 'lightning' | 'balllightning'
export type EngineId = 'tradewind' | 'whirlwind' | 'monsoon' | 'mistral' | 'solarwind'
export type CoatId = 'vela' | 'mara' | 'kingfisher' | 'midnight' | 'blueonion' | 'gold' | 'firebird'

/** A hull and what the workshop has mounted on it. */
export interface Fit {
  hull: HullId
  gun: GunId
  engine: EngineId
  coat: CoatId
}
export type Slot = keyof Fit
export type PartId = Fit[Slot]
/** How far the workshop has improved what is mounted, from 1 up. A coat cannot get any better. */
export type Ranks = Record<Exclude<Slot, 'coat'>, number>

/** Where a pilot looks, which has nothing to do with where the ship points. Guns shoot at whatever is in the middle of it. */
export interface Sight {
  /** Where the camera is, seen from the ship but along the axes of the world. */
  eye: Vec3
  direction: Vec3
  /** The hull always turns along. Otherwise it only does so under power, so that one can look at it from all sides. */
  leads: boolean
}

/** What a pilot wants, no matter whether it came from a mouse, a thumb or an AI. */
export interface PilotInput {
  /** Pilots fly along their look. Null for computers, who steer with the three axes below and aim with the nose. */
  sight: Sight | null
  /** -1..1, positive raises the nose */
  pitch: number
  /** -1..1, positive turns right */
  yaw: number
  /** -1..1, positive rolls right */
  roll: number
  /** -1 brakes or backs up, 0 cruises, 1 is full throttle */
  throttle: number
  /** -1..1, positive slides right */
  strafe: number
  /** -1..1, positive slides up */
  lift: number
  boost: boolean
  /** Shoots, or mines when there is a deposit in the middle of the view. */
  fire: boolean
  missile: boolean
  /** Radians around the target within which shots are pulled onto it. Thumbs get more than a mouse. */
  aimAssist: number
  /** A place to travel to, no matter how far. Asking again while the ship is still turning calls the jump off. */
  jumpTo: PlaceId | null
  /** Sells the cargo to whoever is close enough to buy it. */
  trade: boolean
}

/** On the way to another place, be it a cruise, a hyperjump or a flight through a gate. */
export interface JumpState {
  /** The ship first turns its nose to the destination, then it goes. */
  phase: 'align' | 'under way'
  from: PlaceId
  to: PlaceId
  /** Seconds since the phase began. */
  age: number
  /** How long the ship will be under way. */
  seconds: number
  /** Where the ship was in the old place when it left, and which way it flew. */
  departure: Vec3
  heading: Vec3
}

/** How ships that nobody plays come and go, in front of everybody. */
export interface Warp {
  way: 'in' | 'out'
  /** Negative for those who follow a moment after their leader. */
  age: number
  /** Where an arriving ship comes out, or where a leaving one has set off. */
  spot: Vec3
}

export interface Mount {
  /** The giant or the boss it belongs to. */
  giantId: number
  /** In the axes of the giant. */
  offset: Vec3
  up: Vec3
}

export interface ShipState {
  id: number
  kind: ShipKind
  team: Team
  /** Whom it fights for in the war. Null for everybody who stays out of it. */
  faction: Faction | null
  level: number
  /** Null for everybody who flies a ship the way it left the factory. */
  fit: Fit | null
  ranks: Ranks | null
  position: Vec3
  velocity: Vec3
  orientation: Quat
  /** Radians per second in the ship's own axes. */
  angularVelocity: Vec3
  /** Pose before the latest step. Rendering interpolates from here. */
  lastPosition: Vec3
  lastOrientation: Quat

  shield: number
  hull: number
  energy: number
  secondsSinceDamage: number
  secondsSinceEnergyUse: number

  boosting: boolean
  /** Set when boost drains the energy. Clears once the key is released and some energy returns. */
  boostExhausted: boolean
  gunCooldown: number
  /** Counts the shots, because guns take turns. */
  nextGun: number
  /** Where the pilot looks, null for computers. */
  sight: Sight | null
  missiles: number
  /** Seconds until the next missile is loaded. */
  missileReload: number
  missileTriggerHeld: boolean

  targetId: number | null
  /** 0..1, a missile homes only once this reaches 1. */
  lock: number

  /** Deposit in the middle of the view, close enough for the beam. */
  depositId: string | null
  /** Where the mining beam hits, null while it is off. */
  beam: Vec3 | null
  /** 0..1, how far the beam is with the next piece. */
  drilled: number

  jump: JumpState | null
  warp: Warp | null
  /** 0..1, heat of a hull standing in the fierce light close to the star. */
  heat: number
  /** Seconds of fire at the Flock that still pass for an accident. */
  offence: number
  /** Seconds for which the Flock hunts this pilot. */
  wanted: number
  mount: Mount | null

  alive: boolean
  /** Counts down after a player ship is destroyed. */
  respawnIn: number
}

export interface ProjectileState {
  id: number
  kind: 'bolt' | 'missile'
  /** Which gun it came from, null for missiles and guns nobody can buy. */
  gun: GunId | null
  team: Team
  faction: Faction | null
  ownerId: number
  position: Vec3
  lastPosition: Vec3
  velocity: Vec3
  life: number
  damage: number
  /** Meters around the point of impact in which others are hurt as well. */
  blast: number
  /** 0..1, share of the damage that ignores the shield. */
  piercing: number
  targetId: number | null
  /** Radians per second by which the shot turns after its target. */
  homing: number
  /** Lightning that jumps out of the shot on its way, and seconds until the next one. */
  discharge: Discharge | null
  dischargeIn: number
}

export interface Discharge {
  /** Meters. */
  range: number
  damage: number
  /** Seconds between two of them. */
  interval: number
}

export interface Sphere {
  position: Vec3
  radius: number
}

export interface Rock extends Sphere {
  /** Tells where the rock belongs, so it is the same one on every visit. */
  id: string
  ore: Ore | null
  /** How many pieces an untouched deposit holds. */
  pieces: number
}

/** Something to pick up. It floats towards the nearest ship with room for it. */
export interface Drop {
  id: number
  item: Loot
  /** Carats and experience come in lumps, everything else piece by piece. */
  amount: number
  /** Whoever has earned it. It finds its owner from any distance, and nobody else can take it. */
  ownerId: number | null
  /** Seconds since it flew out. */
  age: number
  position: Vec3
  lastPosition: Vec3
  velocity: Vec3
}

/** Pirates and patrols fight the same way, only not on the same side. */
export interface FighterBrain {
  mode: 'patrol' | 'approach' | 'attack' | 'break'
  timer: number
  breakDirection: Vec3
  burst: number
  /** Middle of the patrol route. */
  post: Vec3
  /** Whoever wakes up when one of them does. */
  squadId: number
  /** The enemy it is after. */
  preyId: number | null
  /** The ship it flies beside instead of circling a post: its leader or a trader it protects. */
  wardId: number | null
}

/** Pirates who belong together. */
export interface Squad {
  id: number
  /** Which guard of the place this is, null for pirates who came for a single fight. */
  guard: number | null
  /** They came from elsewhere and go back once nobody is left to fight. */
  visiting: boolean
  /** Seconds since the last of them was destroyed. */
  gone: number
}

/** A straight line through a place. */
export interface Lane {
  start: Vec3
  course: Vec3
  /** Meters from the start to the berth, and to the point where ships jump away. */
  stopAfter: number
  leaveAfter: number
}

/** A trader calls for help. */
export interface Alarm {
  age: number
  /** Seconds since the last pirate was near. */
  quiet: number
  /** Pilots who have hit one of the attackers. */
  helpers: number[]
}

/** What a trader is up to. */
export interface Errand {
  lane: Lane
  /** Those who only pass by are outbound from the beginning. */
  stage: 'inbound' | 'docked' | 'outbound'
  /** Which arm of the station and its lane it has booked, null for somebody who does not stop here. */
  dock: number | null
  /** Seconds left at the dock. */
  rest: number
  cargo: Ore
  /** Counts the traders of a place, so that no two of them go by the same name. */
  callsign: number
  alarm: Alarm | null
}

/** Who is expected at a place. All numbers are seconds. */
export interface Traffic {
  nextTrader: number
  nextRaid: number
  nextPatrol: number
  callsigns: number
}

export type Prices = Readonly<Record<Ore, number>>

/** What somebody has sold. */
export interface Sale {
  item: Ore
  amount: number
}

/** A ship hundreds of meters long. Its weapons are mounted ships of their own. */
export interface GiantState {
  id: number
  kind: GiantKind
  /** Null for the giants of the pirates. */
  faction: Faction | null
  position: Vec3
  lastPosition: Vec3
  orientation: Quat
  lastOrientation: Quat
  velocity: Vec3
  /** Calm until it sees an enemy. Dying is a chain of explosions that ends with a big one, leaving a jump to safety. */
  phase: 'calm' | 'fight' | 'dying' | 'leaving'
  /** Seconds since the phase began. */
  age: number
  /** Fighters it may still send out, and seconds until the next ones. */
  hangar: number
  launchIn: number
  /** Whoever destroyed its heart. */
  killerId: number | null
}

export type RaidStage =
  /** Sits in his hoop with closed wings until somebody comes close. */
  | 'asleep'
  | 'waking'
  /** Every one of his burning feathers has to go. */
  | 'feathers'
  | 'opening'
  /** The heart lies open. */
  | 'heart'
  | 'falling'
  /** Everything is dark and it looks like the end. */
  | 'ashes'
  /** Born again, small and fast. */
  | 'phoenix'
  | 'won'

/** What the boss is doing. Age counts seconds since it began. */
export type RaidAttack =
  /** Hoops of fire, one after another. Their middle is safe. */
  | { type: 'rings'; age: number; left: number }
  /** Beams around the player that close like a cage. The course is their axis. */
  | { type: 'cage'; age: number; course: Vec3 }
  /** A flash that burns everything it can see. */
  | { type: 'nova'; age: number }
  /** Aims, darts along a straight line and has to catch his breath, for longer after hitting something hard. */
  | { type: 'dash'; age: number; course: Vec3; hasHit: boolean; stunnedAt: number | null }

export interface FireRing {
  id: number
  position: Vec3
  lastPosition: Vec3
  velocity: Vec3
  radius: number
  age: number
  targetId: number
  /** Unit vector across the course. The rim comes for the ship, the middle flies beside it. */
  offset: Vec3
  /** Close to the ship it stops following and flies straight on. */
  released: boolean
  /** Hurts or helps only once. */
  spent: boolean
}

/** A piece of the trail a dash leaves behind. */
export interface Flame extends Sphere {
  age: number
}

/** A broken piece of a dead gate, thick enough to hide behind. */
export interface Shelter {
  position: Vec3
  orientation: Quat
  /** The flash melts whatever has stopped it. */
  standing: boolean
}

/** What is left in the ashes, with a part inside. It flies to the pilot by itself. */
export interface Egg {
  position: Vec3
  lastPosition: Vec3
  velocity: Vec3
  age: number
}

export interface RaidState {
  /** Mounted parts belong to the boss by this id. */
  id: number
  level: number
  stage: RaidStage
  /** Seconds since the stage began. */
  age: number
  position: Vec3
  lastPosition: Vec3
  orientation: Quat
  lastOrientation: Quat
  velocity: Vec3
  /** 0 closed around the body, 1 spread. */
  wings: number
  lastWings: number
  attack: RaidAttack | null
  /** Seconds until the next attack, and how many the stage has seen. */
  pause: number
  attacks: number
  feathers: number[]
  furnaceId: number | null
  phoenixId: number | null
  rings: FireRing[]
  flames: Flame[]
  shelters: Shelter[]
  egg: Egg | null
  /** Everybody is down. The stage starts over once somebody comes back. */
  lost: boolean
}

/** How a battle for a system has ended. Every hour has its own battle. */
export interface Outcome {
  hour: number
  winner: Faction
}

export type WarStage =
  /** Both fleets fight for the upper hand, and both flagships are out of reach behind their shields. */
  | 'clash'
  /** The shield of the enemy has collapsed. */
  | 'breach'
  | 'won'
  | 'lost'

/** A battle between two fleets. */
export interface WarState {
  /** Which one it is, so that it still counts for the right hour when it takes longer. */
  hour: number
  /** What both sides want. */
  system: SystemId
  /** The side the pilots are on. */
  side: Faction
  stage: WarStage
  /** Seconds since the stage began, and seconds until it ends no matter what. */
  age: number
  left: number
  /** Points of both sides. With enough of them the shield of the other flagship breaks. */
  scores: Record<Faction, number>
  /** Seconds until each side gets fresh ships. */
  reserves: Record<Faction, number>
  /** Seconds until the flagships fire at each other again. */
  salvoIn: number
}

export type Goal =
  | { type: 'reach'; place: PlaceId; landmark: LandmarkKind; range: number }
  | { type: 'gather'; place: PlaceId; item: Item; amount: number }
  | { type: 'hunt'; place: PlaceId; amount: number }
  | { type: 'giant'; place: PlaceId; kind: GiantKind }
  | { type: 'relight'; place: PlaceId }
  | { type: 'raid'; place: PlaceId }

export type ChapterId = 'gate' | 'iron' | 'ice' | 'glass' | 'core' | 'spark' | 'relight' | 'firebird'
export type ContractId = 'delivery' | 'patrol' | 'giant' | 'raid'

export interface Quest {
  id: ChapterId | ContractId
  goal: Goal
  xp: number
  /** Money on completion. */
  pay: number
}

/** What stays with a player between flights. */
export interface PilotState {
  /** Null until the pilot has chosen a side. */
  faction: Faction | null
  /** The last battle for each system the pilot has fought in. */
  battles: Partial<Record<SystemId, Outcome>>
  xp: number
  money: number
  /** Everything ever bought, mounted or not. */
  parts: PartId[]
  fit: Fit
  /** How far a part has been improved. Parts that are not listed are as they came. */
  ranks: Partial<Record<PartId, number>>
  cargo: Cargo
  stock: Stock
  /** Number of finished chapters of the story. */
  chapter: number
  /** Paid work, offered once the story is over. */
  contract: Quest | null
  /** Pirates or giants destroyed for the current quest. */
  tally: number
}

export interface World {
  time: number
  /** Seconds on the clock on the wall, set by whoever runs the world. The war goes on while nobody plays. */
  now: number
  randomState: number
  nextId: number
  place: PlaceId
  ships: ShipState[]
  projectiles: ProjectileState[]
  /** Rocks around the players. The field goes on forever, so only this part is kept. */
  rocks: Rock[]
  /** Which cells of the field the rocks were gathered from. */
  rocksKey: string
  /** Pieces already taken from deposits, by the id of the rock. */
  mined: Record<string, number>
  /** Damage done to rocks, by their id. Those that have taken too much are gone. */
  worn: Record<string, number>
  drops: Drop[]
  brains: Record<number, FighterBrain>
  squads: Squad[]
  errands: Record<number, Errand>
  /** Null where nobody ever passes by. */
  traffic: Traffic | null
  /** Rolled once. Decides what the stations are short of, so that every visit finds other prices. */
  season: number
  giants: GiantState[]
  /** The freighter that wanders from place to place. No place means it is gone for now. */
  wanderer: { place: PlaceId | null; timer: number }
  /** 0 is a dark ruin, 1 a gate that shines again. */
  gate: number
  /** The boss of this place and everything he throws around. */
  raid: RaidState | null
  /** The battle in this place. */
  war: WarState | null
  pilots: Record<number, PilotState>
}

/** One-off happenings of a step. Graphics, sound and HUD react to these. */
export type WorldEvent =
  | { type: 'gunFired'; shipId: number; gun: GunId | null; hardpoint: number; position: Vec3 }
  | { type: 'missileFired'; shipId: number; position: Vec3 }
  | { type: 'missileExploded'; position: Vec3 }
  | { type: 'shellExploded'; position: Vec3; radius: number }
  | { type: 'rockHit'; position: Vec3 }
  | { type: 'hullHit'; position: Vec3 }
  | { type: 'deflected'; shipId: number; attackerId: number; position: Vec3 }
  | { type: 'shipHit'; shipId: number; attackerId: number | null; position: Vec3; onShield: boolean; damage: number }
  | { type: 'shieldDown'; shipId: number }
  | { type: 'shipDestroyed'; shipId: number; kind: ShipKind; team: Team; faction: Faction | null; level: number; attackerId: number | null; position: Vec3; velocity: Vec3 }
  | { type: 'shipRespawned'; shipId: number }
  | { type: 'collision'; shipId: number; position: Vec3; speed: number }
  /** No faction means pirates. */
  | { type: 'enemiesAlerted'; squadId: number; kinds: ShipKind[]; faction: Faction | null; preyId: number }
  | { type: 'patrolAlerted'; shipId: number; preyId: number }
  | { type: 'warped'; way: Warp['way']; shipId: number; position: Vec3; course: Vec3 }
  | { type: 'maydayCalled'; shipId: number; position: Vec3 }
  /** `shipId` is the pilot who has helped. */
  | { type: 'traderSaved'; shipId: number; traderId: number; pay: number; xp: number }
  | { type: 'traderLost'; shipId: number; kind: TraderKind; callsign: number; position: Vec3 }
  /** Still an accident. */
  | { type: 'flockHit'; shipId: number; attackerId: number }
  | { type: 'flockAngered'; shipId: number }
  | { type: 'flockAppeased'; shipId: number }
  /** No buyer means the station. The cargo flies from one position to the other. */
  | { type: 'cargoSold'; shipId: number; buyerId: number | null; sales: Sale[]; money: number; position: Vec3; to: Vec3 }
  | { type: 'pieceMined'; shipId: number; item: Item; position: Vec3 }
  /** Shot to pieces, or a deposit with nothing left inside. */
  | { type: 'rockBroken'; rock: Rock; shipId: number }
  | { type: 'collected'; shipId: number; item: Loot; amount: number; position: Vec3 }
  | { type: 'jumpStarted'; shipId: number; to: PlaceId }
  | { type: 'jumpCancelled'; shipId: number }
  | { type: 'jumpLaunched'; shipId: number; to: PlaceId }
  | { type: 'placeEntered'; shipId: number; place: PlaceId }
  | { type: 'arrived'; shipId: number; place: PlaceId }
  | { type: 'giantAlerted'; giantId: number; kind: GiantKind }
  | { type: 'heartExposed'; giantId: number; position: Vec3 }
  | { type: 'giantCracked'; giantId: number; position: Vec3; size: number }
  | { type: 'giantDestroyed'; giantId: number; kind: GiantKind; faction: Faction | null; attackerId: number | null; position: Vec3; orientation: Quat; velocity: Vec3 }
  /** A flagship jumps to safety. */
  | { type: 'giantLeft'; giantId: number; kind: GiantKind; position: Vec3; course: Vec3 }
  /** One flagship shoots at the other. */
  | { type: 'salvoFired'; faction: Faction; giantId: number; targetId: number; position: Vec3 }
  | { type: 'warStage'; stage: WarStage; side: Faction }
  /** What a pilot gets for a battle. Everybody is paid in full once an hour. */
  | { type: 'warPaid'; shipId: number; hasWon: boolean; isFirst: boolean; xp: number; money: number }
  | { type: 'questFinished'; shipId: number; quest: Quest }
  | { type: 'questStarted'; shipId: number; quest: Quest }
  | { type: 'levelUp'; shipId: number; level: number }
  | { type: 'gateLit'; position: Vec3 }
  | { type: 'gatePassed'; shipId: number; position: Vec3 }
  | { type: 'discharged'; position: Vec3; to: Vec3 }
  | { type: 'raidStage'; stage: RaidStage; position: Vec3 }
  | { type: 'raidRetried'; stage: RaidStage }
  | { type: 'ringFired'; position: Vec3 }
  | { type: 'ringPassed'; shipId: number; position: Vec3 }
  | { type: 'cageStarted'; position: Vec3 }
  | { type: 'cageClosed'; position: Vec3 }
  | { type: 'novaStarted'; position: Vec3 }
  | { type: 'novaBurst'; position: Vec3 }
  | { type: 'shelterMelted'; index: number; position: Vec3 }
  | { type: 'birdCracked'; position: Vec3; size: number }
  | { type: 'dashStarted'; shipId: number; position: Vec3 }
  | { type: 'emberEaten'; position: Vec3 }
  | { type: 'eggLaid'; position: Vec3 }
  /** No part means the pilot already has all of them and gets money instead. */
  | { type: 'spoilsTaken'; shipId: number; part: PartId | null; money: number; position: Vec3 }
