// Every number that shapes how the game feels lives here. Units: meters, seconds, radians.

import { UP, type Vec3, vec3 } from './math.ts'
import type { Discharge, Faction, HullId, MountedKind, Prices, ShipKind, WarshipKind } from './types.ts'

export interface GunSpec {
  damage: number
  /** Seconds between shots. The guns of a ship take turns. */
  interval: number
  /** Bolts per pull of the trigger. */
  bolts: number
  speed: number
  life: number
  energy: number
  spread: number
  /** Meters around the impact in which others are hurt as well. */
  blast: number
  /** 0..1, share of the damage that ignores the shield. */
  piercing: number
  /** Radians per second by which a shot turns after its target. */
  homing: number
  /** Lightning that jumps out of the shot on its way, null for most guns. */
  discharge: Discharge | null
  /** From the middle of a turret to the end of its barrel, in widths of the turret. */
  reach: number
}

/** A place on a hull where shots come out. */
export interface Hardpoint {
  /** The bearing the barrels swing on. */
  position: Vec3
  /** The way the dome of a turret looks. It cannot shoot down through the hull. Null for guns that are built in and point ahead. */
  up: Vec3 | null
  /** Width of the turret in meters. */
  size: number
  /** Where a part of the hull stands in the way. */
  blind: Vec3 | null
}

export interface MissileSpec {
  capacity: number
  reload: number
  damage: number
  speed: number
  turnRate: number
  life: number
  lockSeconds: number
  lockAngle: number
  lockRange: number
}

export interface ShipSpec {
  radius: number
  /** Long hulls are a chain of spheres: meters from the middle to the first and the last of them. */
  stretch: number
  /** The chain stands instead of lying along the course. */
  upright?: true
  /** Below zero for ships that can back up. */
  brakeSpeed: number
  cruiseSpeed: number
  maxSpeed: number
  boostSpeed: number
  strafeSpeed: number
  /** How quickly velocity follows the nose. Lower drifts more. */
  grip: number
  boostGrip: number
  pitchRate: number
  yawRate: number
  rollRate: number
  turnResponse: number
  shield: number
  shieldRegen: number
  shieldDelay: number
  hull: number
  energy: number
  energyRegen: number
  energyDelay: number
  boostDrain: number
  /** Shield that returns every second of a boost. */
  boostMending: number
  gun: GunSpec
  hardpoints: readonly Hardpoint[]
  missile: MissileSpec | null
  /** Where missiles start. */
  launcher?: Vec3
}

/** One ordinary bolt at a time. */
export const PLAIN = { bolts: 1, blast: 0, piercing: 0, homing: 0, discharge: null, reach: 0 }

/** Guns in the hull itself, one on each side unless they sit in the middle. */
const builtIn = (x: number, y: number, z: number): Hardpoint[] =>
  (x === 0 ? [0] : [x, -x]).map((side) => ({ position: vec3(side, y, z), up: null, size: 0, blind: null }))

const turret = (size: number, position: Vec3, up: Vec3 = UP, blind: Vec3 | null = null): Hardpoint => ({ position, up, size, blind })
/** The same turret on both sides. */
const turrets = (size: number, { x, y, z }: Vec3, up: Vec3 = UP): Hardpoint[] =>
  [1, -1].map((side) => turret(size, vec3(x * side, y, z), vec3(up.x * side, up.y, up.z)))

/** Generators and hearts never shoot. */
const UNARMED: GunSpec = {
  ...PLAIN,
  damage: 0,
  interval: 1,
  speed: 1,
  life: 0,
  energy: 0,
  spread: 0,
}

/** A part bolted to a giant: nothing about it flies, so only its size, toughness and gun matter. */
const mounted = (radius: number, hull: number, gun: GunSpec = UNARMED, hardpoints: Hardpoint[] = []): ShipSpec => ({
  radius,
  stretch: 0,
  brakeSpeed: 0,
  cruiseSpeed: 0,
  maxSpeed: 0,
  boostSpeed: 0,
  strafeSpeed: 0,
  grip: 0,
  boostGrip: 0,
  pitchRate: 0.9,
  yawRate: 0.9,
  rollRate: 0,
  turnResponse: 0,
  shield: 0,
  shieldRegen: 0,
  shieldDelay: 0,
  hull,
  energy: 1,
  energyRegen: 0,
  energyDelay: 0,
  boostDrain: 0,
  boostMending: 0,
  gun,
  hardpoints,
  missile: null,
})

const MOUNTED: Record<MountedKind, ShipSpec> = {
  turret: mounted(7, 80, {
    ...PLAIN,
    damage: 7,
    interval: 0.24,
    speed: 560,
    life: 2.8,
    energy: 0,
    spread: 0.011,
  }, builtIn(1.9, 1.6, -11)),
  generator: mounted(12, 230),
  heart: mounted(17, 620),
  /** A flagship is forty times as long as a cruiser, and everything on it is as large as a ship. */
  battery: mounted(15, 260, {
    ...PLAIN,
    damage: 11,
    interval: 0.5,
    speed: 520,
    life: 3.2,
    energy: 0,
    spread: 0.012,
  }, builtIn(4.2, 3.6, -24)),
  projector: mounted(26, 480),
  reactor: mounted(46, 2000),
  feather: mounted(20, 230, {
    ...PLAIN,
    damage: 5,
    interval: 0.13,
    speed: 470,
    life: 3.4,
    energy: 0,
    spread: 0.02,
  }, builtIn(0, 0, -16)),
  furnace: mounted(24, 2100),
}

const MISSILE: MissileSpec = {
  capacity: 2,
  reload: 7,
  damage: 60,
  speed: 480,
  turnRate: 2.4,
  life: 6,
  lockSeconds: 0.7,
  lockAngle: 0.3,
  lockRange: 1400,
}

/** What all ships of pilots have in common: they stand still until somebody wants them to move. */
const PILOTED = {
  brakeSpeed: -55,
  cruiseSpeed: 0,
  boostGrip: 1.6,
  rollRate: 1.6,
  shieldRegen: 16,
  shieldDelay: 4.5,
  energy: 100,
  energyRegen: 22,
  energyDelay: 0.5,
  boostDrain: 24,
  boostMending: 0,
}

/** The gun every hull leaves the factory with. */
export const FACTORY_GUN: GunSpec = {
  ...PLAIN,
  damage: 6,
  interval: 0.11,
  speed: 950,
  life: 1.4,
  energy: 1.1,
  spread: 0.0015,
  reach: 1.65,
}

/** The ships of pilots. Prices and what else sets them apart are in parts.ts. */
const HULL_SPECS: Record<HullId, ShipSpec> = {
  /** An armored cruiser: two jaws around a cannon, a deck full of turrets and a tower. */
  ironclad: {
    ...PILOTED,
    radius: 6.5,
    stretch: 11,
    maxSpeed: 190,
    boostSpeed: 360,
    strafeSpeed: 75,
    grip: 2.3,
    pitchRate: 0.9,
    yawRate: 1,
    turnResponse: 4.2,
    shield: 110,
    hull: 130,
    gun: FACTORY_GUN,
    hardpoints: [
      turret(2, vec3(0, 2.63, -5.4), UP, vec3(0, 0, 1)),
      turret(2, vec3(0, 3.54, -2), UP, vec3(0, 0, 1)),
      ...turrets(1.6, vec3(5.1, 1.96, 2.7), vec3(0.119, 0.993, 0)),
      turret(1.8, vec3(0, -3.56, -1.4), vec3(0, -1, 0)),
    ],
    missile: MISSILE,
    launcher: vec3(0, 1.2, 12),
  },
  /** A slim body inside of a huge ring. The ring is the drive, and nothing turns as quickly. */
  saturn: {
    ...PILOTED,
    radius: 11,
    stretch: 4,
    maxSpeed: 230,
    boostSpeed: 430,
    strafeSpeed: 105,
    grip: 2.9,
    pitchRate: 1.25,
    yawRate: 1.4,
    turnResponse: 5.4,
    shield: 130,
    hull: 90,
    energy: 125,
    gun: FACTORY_GUN,
    hardpoints: turrets(2.5, vec3(15.05, 0, 0), vec3(1, 0, 0)),
    missile: MISSILE,
    launcher: vec3(0, 2.4, 6),
  },
  /** A tower that flies standing up. Slow, but there is hardly a way through its armor. */
  obelisk: {
    ...PILOTED,
    radius: 6,
    stretch: 15,
    upright: true,
    maxSpeed: 170,
    boostSpeed: 330,
    strafeSpeed: 65,
    grip: 2,
    pitchRate: 0.75,
    yawRate: 0.85,
    turnResponse: 3.6,
    shield: 220,
    hull: 170,
    gun: FACTORY_GUN,
    hardpoints: [...turrets(2, vec3(6.18, -1.45, 0.3), vec3(1, 0, 0)), ...turrets(2, vec3(6.18, 4.34, 0.3), vec3(1, 0, 0))],
    missile: { ...MISSILE, capacity: 3 },
    launcher: vec3(0, 15, 2),
  },
  /** An armored shell with five arms around a small star. Nobody has ever met two of them. */
  kraken: {
    ...PILOTED,
    radius: 11,
    stretch: 12,
    maxSpeed: 240,
    boostSpeed: 460,
    strafeSpeed: 105,
    grip: 2.7,
    pitchRate: 1.1,
    yawRate: 1.2,
    turnResponse: 4.8,
    shield: 260,
    hull: 260,
    energy: 150,
    gun: FACTORY_GUN,
    hardpoints: [...turrets(2.9, vec3(5.34, 7.35, 10.4), vec3(0.588, 0.809, 0)), turret(2.9, vec3(0, -8.79, 10.4), vec3(0, -1, 0))],
    missile: { ...MISSILE, capacity: 5, reload: 5 },
    launcher: vec3(0, 6.5, 14),
  },
}

/** What the ships of both fleets have in common. */
const NAVAL = {
  /** Warships can back away from somebody who comes too close. */
  brakeSpeed: -35,
  strafeSpeed: 60,
  boostGrip: 1.6,
  rollRate: 1.6,
  shieldRegen: 7,
  shieldDelay: 6,
  energy: 100,
  energyRegen: 22,
  energyDelay: 0.5,
  boostDrain: 14,
  boostMending: 0,
  missile: null,
}

/** The battle for a system. */
export const WAR = {
  /** With this many points the shield of the other flagship breaks. */
  goal: 1000,
  /** The battle has been going on for a while, and it does not look good. Without a pilot it would be lost. */
  scores: { ours: 60, theirs: 240 },
  clashSeconds: 540,
  /** After that the beaten flagship has repaired its drive and gets away. */
  breachSeconds: 420,
  points: { frigate: 6, heavy: 18, pilot: 12 },
  /** Pilots decide battles: whatever they destroy counts this many times. */
  heroism: 5,
  /** Ships of a side that fight at the same time. Iron lasts longer than speed, so Vela sends two more. */
  fleets: { vela: { frigates: 9, heavies: 2 }, mara: { frigates: 7, heavies: 2 } },
  /** The other side always brings a few more. That is why they need pilots. */
  outnumbered: 3,
  /** Seconds between two wings of fresh ships. */
  reserveSeconds: 6,
  /** Seconds between two salvos of the flagships. */
  salvo: [4, 7],
  /** What commanders ask for on top: how long it takes, what it is worth and how many seconds there are between two of them. */
  orders: { seconds: { bombers: 70, ace: 75, rescue: 45 }, points: 90, first: 16, pause: [18, 34] },
  /** What the winners share, for each level of a pilot. */
  xp: 150,
  carats: 3000,
  /** Money and experience for a single ship. There are so many of them that they are worth less than anywhere else. */
  bounty: 0.12,
  /** For another victory in the same hour, and for a defeat. */
  repeatShare: 0.35,
  defeatShare: 0.12,
} as const

/** What the fleets are made of. */
export const FLEETS: Record<Faction, { frigate: WarshipKind; heavy: WarshipKind }> = {
  vela: { frigate: 'lancet', heavy: 'spinnaker' },
  mara: { frigate: 'cleaver', heavy: 'anvil' },
}

/** Vela builds quick ships behind strong shields, Mara slow ones out of a lot of iron. */
const WARSHIPS: Record<WarshipKind, ShipSpec> = {
  /** A blade with a single long gun. */
  lancet: {
    ...NAVAL,
    rollRate: 6.5,
    strafeSpeed: 90,
    radius: 7,
    stretch: 24,
    cruiseSpeed: 95,
    maxSpeed: 220,
    boostSpeed: 400,
    grip: 2.6,
    pitchRate: 1.45,
    yawRate: 1.5,
    turnResponse: 5,
    shield: 60,
    hull: 45,
    gun: { ...PLAIN, damage: 16, interval: 0.34, speed: 980, life: 1.4, energy: 0, spread: 0.008 },
    hardpoints: builtIn(0, 0, -39),
  },
  /** A mast with a huge mirror in front of it. */
  spinnaker: {
    ...NAVAL,
    strafeSpeed: 55,
    radius: 13,
    stretch: 27,
    cruiseSpeed: 70,
    maxSpeed: 130,
    boostSpeed: 200,
    grip: 1.6,
    pitchRate: 0.65,
    yawRate: 0.7,
    turnResponse: 2.8,
    shield: 210,
    hull: 120,
    gun: { ...PLAIN, damage: 9, interval: 0.2, speed: 900, life: 1.7, energy: 0, spread: 0.01 },
    hardpoints: [...builtIn(0, 0, -47), ...builtIn(2.4, 2.6, -36), ...builtIn(2.4, -2.6, -36)],
  },
  /** An iron slab with a red-hot edge. */
  cleaver: {
    ...NAVAL,
    rollRate: 6,
    strafeSpeed: 110,
    radius: 10,
    stretch: 18,
    cruiseSpeed: 85,
    maxSpeed: 190,
    boostSpeed: 340,
    grip: 2.4,
    pitchRate: 1.25,
    yawRate: 1.3,
    turnResponse: 4.6,
    shield: 25,
    hull: 88,
    gun: { ...PLAIN, damage: 6, interval: 0.24, speed: 680, life: 1.8, energy: 0, spread: 0.012 },
    hardpoints: builtIn(3.7, 1.2, -27),
  },
  /** A deck and a foot with a furnace in between, and cannons on both of them. */
  anvil: {
    ...NAVAL,
    strafeSpeed: 45,
    radius: 14,
    stretch: 26,
    cruiseSpeed: 60,
    maxSpeed: 115,
    boostSpeed: 175,
    grip: 1.5,
    pitchRate: 0.55,
    yawRate: 0.6,
    turnResponse: 2.6,
    shield: 90,
    hull: 250,
    gun: { ...PLAIN, damage: 13, interval: 0.42, speed: 620, life: 2.1, energy: 0, spread: 0.012 },
    hardpoints: [...builtIn(11, 11, -20), ...builtIn(11, -9.4, -27)],
  },
}

export const SHIPS: Record<ShipKind, ShipSpec> = {
  ...MOUNTED,
  ...HULL_SPECS,
  ...WARSHIPS,
  vulture: {
    radius: 9,
    stretch: 8,
    brakeSpeed: -30,
    cruiseSpeed: 90,
    maxSpeed: 195,
    boostSpeed: 350,
    strafeSpeed: 90,
    grip: 2.4,
    boostGrip: 1.6,
    pitchRate: 1.35,
    yawRate: 1.4,
    rollRate: 6.5,
    turnResponse: 4.8,
    shield: 25,
    shieldRegen: 6,
    shieldDelay: 6,
    hull: 45,
    energy: 100,
    energyRegen: 22,
    energyDelay: 0.5,
    boostDrain: 14,
    boostMending: 0,
    gun: {
      ...PLAIN,
      damage: 5,
      interval: 0.18,
      speed: 480,
      life: 2.2,
      energy: 0,
      spread: 0.014,
    },
    hardpoints: builtIn(3.9, -2.4, -13),
    missile: null,
  },
  condor: {
    radius: 13,
    stretch: 22,
    brakeSpeed: -30,
    cruiseSpeed: 70,
    maxSpeed: 130,
    boostSpeed: 200,
    strafeSpeed: 50,
    grip: 1.6,
    boostGrip: 1.3,
    pitchRate: 0.7,
    yawRate: 0.7,
    rollRate: 1.4,
    turnResponse: 3,
    shield: 120,
    shieldRegen: 8,
    shieldDelay: 6,
    hull: 150,
    energy: 100,
    energyRegen: 22,
    energyDelay: 0.5,
    boostDrain: 14,
    boostMending: 0,
    gun: {
      ...PLAIN,
      damage: 8,
      interval: 0.22,
      speed: 440,
      life: 2.6,
      energy: 0,
      spread: 0.012,
    },
    hardpoints: [...builtIn(8.4, 0.2, -37), ...builtIn(15.9, 0.2, -37)],
    missile: null,
  },
  /** The Firebird after his rebirth. He throws fire in fans of three. */
  phoenix: {
    radius: 20,
    stretch: 0,
    brakeSpeed: 40,
    cruiseSpeed: 120,
    maxSpeed: 215,
    boostSpeed: 320,
    strafeSpeed: 60,
    grip: 2.6,
    boostGrip: 2,
    pitchRate: 1.15,
    yawRate: 1.15,
    rollRate: 2.4,
    turnResponse: 4.5,
    shield: 0,
    shieldRegen: 0,
    shieldDelay: 0,
    hull: 3700,
    energy: 100,
    energyRegen: 30,
    energyDelay: 0.5,
    boostDrain: 10,
    boostMending: 0,
    gun: {
      ...PLAIN,
      damage: 6,
      interval: 0.32,
      bolts: 3,
      speed: 450,
      life: 2.4,
      energy: 0,
      spread: 0.05,
    },
    hardpoints: builtIn(0, 2, -20),
    missile: null,
  },
  /** A spark from the ashes on its way back to him. */
  ember: {
    radius: 10,
    stretch: 0,
    brakeSpeed: 60,
    cruiseSpeed: 100,
    maxSpeed: 150,
    boostSpeed: 150,
    strafeSpeed: 0,
    grip: 1.4,
    boostGrip: 1.4,
    pitchRate: 1.6,
    yawRate: 1.6,
    rollRate: 0,
    turnResponse: 3,
    shield: 0,
    shieldRegen: 0,
    shieldDelay: 0,
    hull: 16,
    energy: 1,
    energyRegen: 0,
    energyDelay: 0,
    boostDrain: 0,
    boostMending: 0,
    gun: UNARMED,
    hardpoints: [],
    missile: null,
  },
  /** A freighter that carries its cargo on the outside. It needs its time for everything. */
  pelican: {
    radius: 12,
    stretch: 43,
    brakeSpeed: 0,
    cruiseSpeed: 48,
    maxSpeed: 82,
    boostSpeed: 115,
    strafeSpeed: 0,
    grip: 1.1,
    boostGrip: 1,
    pitchRate: 0.2,
    yawRate: 0.24,
    rollRate: 0.4,
    turnResponse: 1.2,
    shield: 240,
    shieldRegen: 8,
    shieldDelay: 8,
    hull: 320,
    energy: 100,
    energyRegen: 10,
    energyDelay: 1,
    boostDrain: 6,
    boostMending: 0,
    gun: UNARMED,
    hardpoints: [],
    missile: null,
  },
  /** Quick and in love with everything that glitters. */
  magpie: {
    radius: 14,
    stretch: 0,
    brakeSpeed: 0,
    cruiseSpeed: 82,
    maxSpeed: 145,
    boostSpeed: 230,
    strafeSpeed: 0,
    grip: 1.8,
    boostGrip: 1.5,
    pitchRate: 0.6,
    yawRate: 0.7,
    rollRate: 1.2,
    turnResponse: 2.6,
    shield: 100,
    shieldRegen: 8,
    shieldDelay: 6,
    hull: 120,
    energy: 100,
    energyRegen: 12,
    energyDelay: 0.5,
    boostDrain: 10,
    boostMending: 0,
    gun: UNARMED,
    hardpoints: [],
    missile: null,
  },
  /** Watches over the traders. */
  kestrel: {
    radius: 11,
    stretch: 0,
    brakeSpeed: -40,
    cruiseSpeed: 100,
    maxSpeed: 225,
    boostSpeed: 420,
    strafeSpeed: 115,
    grip: 2.4,
    boostGrip: 1.6,
    pitchRate: 1.4,
    yawRate: 1.45,
    rollRate: 6.5,
    turnResponse: 4.6,
    shield: 70,
    shieldRegen: 10,
    shieldDelay: 5,
    hull: 80,
    energy: 100,
    energyRegen: 22,
    energyDelay: 0.5,
    boostDrain: 14,
    boostMending: 0,
    gun: {
      ...PLAIN,
      damage: 5,
      interval: 0.15,
      speed: 820,
      life: 1.5,
      energy: 0,
      spread: 0.01,
    },
    hardpoints: builtIn(2.9, 2.5, -17),
    missile: null,
  },
}

/** Energy that has to return before an exhausted boost works again. */
export const BOOST_RESTART_ENERGY = 18

export const TARGETING = {
  range: 1700,
  cone: 0.55,
  /** The current target keeps this much advantage, so the marker does not flicker between two ships. */
  stickiness: 0.16,
}

export const MINING = {
  range: 460,
  /** Radians the pilot may look past the rock. */
  tolerance: 0.05,
  /** An enemy this close matters more than ore. */
  enemyRange: 1100,
  secondsPerPiece: 0.55,
}

export const DROPS = {
  /** Seconds during which everything flies freely, so that one can see what there is. */
  restSeconds: 0.6,
  /** From here materials start to drift towards the ship. */
  pullRange: 600,
  /** Relics have to be flown to. */
  relicPullRange: 150,
  /** Meters from the hull. */
  collectRange: 18,
  /** After that many seconds nobody comes back for a piece of scrap. */
  lifeSeconds: 240,
}

export const ROCKS = {
  /** Damage a rock can take, times the square of its radius. */
  toughness: 0.28,
  /** Rocks from this radius on never break. They are there to hide behind. */
  mountain: 90,
}

/** Somebody has left them behind, but not empty. */
export const TANKS = {
  /** Meters from the middle to where the explosion does no harm any more. */
  reach: 230,
  /** Right next to it, and how much more of it for each level of danger. */
  damage: 95,
  growth: 0.14,
  /** Speed at which the fire gets to the next tank, in meters per second. */
  pace: 420,
} as const

/** Whatever is weaker than a ship gives way when it is rammed. */
export const RAMMING = {
  /** Damage for each meter per second and each meter of girth. */
  force: 0.11,
  /** Share of its speed that a ship loses. */
  drag: 0.05,
} as const

/**
 * What a piece of ore is worth. The more dangerous the way to it, the more.
 * Nobody pays exactly that: the city and traders add a share, stations have
 * prices of their own, see `market` in src/sim/systems.
 */
export const ORE_PRICES: Prices = { iron: 26, ice: 44, glass: 76, crystal: 130, nectar: 118, pearl: 156, cobalt: 205 }

export const HUB_RULES = {
  /** Meters from the ring of the dock within which a call is enough. */
  callRange: 1600,
  /** What the city pays for ore compared to `ORE_PRICES`. */
  priceRate: 1.3,
}

export const TRADE = {
  /** Meters from the middle of a station, and from a trader, within which cargo changes hands. */
  stationRange: 640,
  traderRange: 260,
  /** What a trader in open space pays compared to `ORE_PRICES`. */
  traderRate: 1.15,
  /** Every station runs short of something for a while and pays more for it. */
  shortageSeconds: 420,
  shortageRate: 1.5,
}

export const JUMP = {
  /** Meters per second at which ships leave a place and arrive in the next one. */
  glide: 90,
  /** The nose has to point this close to the course, in radians. */
  alignedAngle: 0.05,
  minAlignSeconds: 1.5,
  /** The ship leaves even if something keeps it from turning all the way. */
  maxAlignSeconds: 4.5,
  /** The shortest cruise, and how many kilometers add another second. */
  baseSeconds: 5.2,
  kilometersPerSecond: 2600,
  /** Meters flown in the old place before it disappears, and in the new one before the ship stops. */
  run: 130000,
}

/** Free flight across a system. */
export const RUSH = {
  chargeSeconds: 1,
  leaveSeconds: 1.3,
  stopSeconds: 1.5,
  /** How blurred the world gets, 1 is a jump. The planets have to stay visible. */
  pace: 0.8,
  /** How quickly the nose follows the look. */
  turnRate: 1.9,
  /** Kilometers per second in front of a planet. */
  slowest: 7,
  /** Seconds from the star to the outermost planet at full speed. */
  crossingSeconds: 26,
  /** Share of the way to a planet that a ship covers in a second at most. */
  caution: 0.9,
  /** How quickly it gets faster and slower. */
  surge: 0.9,
  brake: 4,
  /** Radii above a planet or a star. The drive skims past at this height instead of coming any closer. */
  closest: 0.42,
  /** From this many radii on the ship starts to fly around whatever is in its way. */
  foresight: 7,
  /** Kilometers and radians within which a place pulls in whoever flies towards it. */
  catchRange: 60,
  catchAngle: 0.3,
  /** Radians off its course within which a place is what the pilot is flying to. */
  approachAngle: 0.9,
  /** Meters around the middle of the open in which ships stop, and how far the next rock has to be away. */
  spread: 24_000,
  room: 320,
}

/** What turns up out of nowhere. All ranges are seconds, and nobody knows which one it will be. */
export const ENCOUNTERS = {
  first: 40,
  pauses: { rush: [9, 42], open: [40, 130], place: [150, 360] },
  /** For how long a signal can be followed. */
  signalSeconds: 9,
  /** How long pirates need to pull somebody out of the rush. */
  grabSeconds: 1.6,
  /** Meters from which somebody first sees what has been found, and from which pirates pounce. */
  view: 640,
  pounce: 1050,
  /** How far enemies follow the level of a pilot above the danger of the system. */
  levelRoom: 3,
  captainLevels: 2,
  /** Pilots below this level could only watch. */
  freighterFrom: 5,
  /** What lies in a hiding place besides everything around it. */
  treasure: [['scrap', 3], ['coil', 2], ['seed', 1]],
  /** Carats for each level of a captain, and the chance of a blueprint in the cabin. */
  bounty: 420,
  plan: 0.65,
} as const

/** The raid on the Firebird. All damage is for level 1 and grows with him. */
export const RAID = {
  /** Meters at which he notices somebody. */
  wakeRange: 1500,
  wakingSeconds: 5,
  openingSeconds: 3.2,
  fallingSeconds: 5.2,
  ashesSeconds: 5.6,
  /** Seconds before the first attack of a stage. */
  firstPause: 4,
}

/** Hoops of fire that try to clip a ship with their rim. Flying through the middle charges the shield. */
export const RINGS = {
  count: 3,
  firstAfter: 0.8,
  interval: 1.3,
  speed: 270,
  life: 11,
  radius: 105,
  rim: 17,
  /** How much of its radius a ring aims beside the ship. */
  aside: 0.88,
  /** Seconds before the ring arrives it stops following. */
  release: 2.2,
  damage: 24,
  /** Share of the shield. */
  mending: 0.3,
}

/** Beams around a ship that close in on it. */
export const CAGE = {
  beams: 6,
  aimSeconds: 1.5,
  closeSeconds: 2.3,
  fadeSeconds: 0.7,
  start: 300,
  end: 26,
  spin: 0.32,
  reach: 3200,
  /** Radians per second by which the axis follows the ship while it aims. */
  tracking: 0.5,
  beamRadius: 9,
  beamDamage: 9,
  pulse: 0.2,
  coreRadius: 72,
  coreDamage: 58,
}

/** A flash that burns everything it can see. */
export const NOVA = {
  chargeSeconds: 8,
  restSeconds: 3.6,
  reach: 4200,
  damage: 130,
}

/** The reborn bird darts at a ship and leaves a trail of flames behind. */
export const DASH = {
  aimSeconds: 1.3,
  /** For so long before the start the course does not change any more. */
  lockSeconds: 0.35,
  flySeconds: 1,
  restSeconds: 2.8,
  /** After he has hit something hard. */
  stunSeconds: 4.5,
  stunDamage: 0.07,
  speed: 880,
  reach: 24,
  damage: 40,
  flameGap: 46,
  flameRadius: 24,
  flameSeconds: 4.5,
  flameDamage: 8,
  pulse: 0.25,
}

/** Sparks that heal the reborn bird when they reach him. After a few waves the ashes are cold. */
export const EMBERS = {
  waves: 3,
  count: 3,
  first: 9,
  interval: 15,
  /** Share of his hull that one of them gives back. */
  healing: 0.05,
  distance: [760, 1000],
} as const

/** To another star: the ship shoots away, digs a tunnel and drops out of it in front of its destination. */
export const HYPERJUMP = {
  approachSeconds: 1.5,
  /** The shortest tunnel, and how many thousands of light years add another second. */
  tunnelSeconds: 3,
  lightYearsPerSecond: 18,
  exitSeconds: 1.7,
  /** Meters flown before the tunnel begins and after it ends. */
  run: 14000,
}

/** Flying through the gate: a rush towards it, the tunnel, and out on the other side. */
export const PASSAGE = {
  approachSeconds: 2.1,
  tunnelSeconds: 3.4,
  exitSeconds: 2,
  /** Meters between the gate and the point where a ship stops after coming out. */
  exitRun: 800,
}

export const PLAYER_RESPAWN_SECONDS = 3

/** More attackers at once would be unfair rather than exciting. */
export const MAX_ATTACKERS = 2

export const PATROL = {
  radius: 650,
  sight: 1500,
  /** The Flock looks out for its traders, so it sees further. */
  watch: 2600,
  /** How far from their post pirates chase somebody. */
  leash: 4600,
  /** Destroyed guards are replaced after this many seconds, but never in front of the player. */
  returnSeconds: 200,
  returnRange: 3000,
  /** Whoever was hired to hunt somewhere does not have to wait for them any longer than this. */
  huntedSeconds: 6,
  /** Visitors without anybody to fight look around for so long before they leave. */
  leaveSeconds: 14,
}

/** The way through a station is a straight line past one of its arms. All in meters. */
export const LANE = {
  approach: 1500,
  departure: 900,
  /** How far lanes over a field of rocks lead, and how close they pass by a pilot. */
  passage: 4600,
  aside: [280, 700],
  /** Room between the middle of a lane and the closest rock. */
  clearance: 48,
} as const

export const WARP = {
  /** Meters a ship covers while it appears or vanishes. */
  run: 7000,
  inSeconds: 0.9,
  outSeconds: 1.5,
}

export const TRAFFIC = {
  /** Seconds between two traders at a station and in the wild, each a range to choose from. */
  station: [11, 24],
  wild: [110, 200],
  /** The first one in the wild comes sooner. */
  firstInWild: [18, 60],
  /** Seconds at the dock. */
  rest: [14, 26],
  /** Raids on a station, and the wait for the first one. */
  raid: [190, 320],
  firstRaid: [70, 130],
  /** Lost patrols are replaced after so many seconds. */
  patrol: 40,
  wing: 2,
  /** While somebody is wanted at a station, more of them come, and sooner. */
  huntAfter: 12,
  hunters: 4,
  /** Chance that somebody lies in wait for a trader in the wild. */
  ambush: 0.6,
  /** From this level of danger on traders do not travel alone. */
  escortFrom: 4,
  /** Chapters of the story after which pirates start to bother traders. */
  peaceUntil: 2,
} as const

export const MAYDAY = {
  /** Pirates further away than this do not count as a threat. */
  range: 2600,
  /** It is over when nobody has been near for so many seconds. */
  quietSeconds: 2.5,
  /** Traders in the wild need so long to get their drive ready when somebody shoots at them. */
  escapeSeconds: 38,
  /** Reward for a pilot who has helped: a fixed part and another for every level. */
  pay: [220, 130],
  xp: [40, 22],
} as const

export const LAW = {
  /** Seconds of fire that pass for an accident, and how much of it is forgotten every second. */
  tolerance: 1.4,
  forgiveness: 0.12,
  /** How long the Flock hunts somebody after the last shot. */
  wantedSeconds: 150,
}

export const HEAT = {
  secondsToOverheat: 24,
  secondsToCool: 5,
  /** Seconds between two burns of an overheated ship, and what each of them costs. */
  pulse: 0.6,
  damage: 5,
}

/** Every level makes a ship this much tougher and stronger. */
export const GROWTH_PER_LEVEL = 0.07
export const MAX_LEVEL = 20
