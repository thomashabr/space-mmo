import type { Peril } from '../sim/raid-warnings.ts'
import type { GiantKind, RaidStage, ShipKind, WarshipKind } from '../sim/types.ts'

// Every word a player can read, except for the story, the names in the galaxy and the
// goods of the workshop, which have files of their own.

export const SHIP_NAMES: Record<ShipKind, string> = {
  ironclad: 'Ironclad',
  saturn: 'Saturn',
  obelisk: 'Obelisk',
  kraken: 'Kraken',
  vulture: 'Vulture',
  condor: 'Condor',
  pelican: 'Pelican',
  magpie: 'Magpie',
  kestrel: 'Kestrel',
  lancet: 'Lancet',
  spinnaker: 'Spinnaker',
  cleaver: 'Cleaver',
  anvil: 'Anvil',
  turret: 'Turret',
  generator: 'Generator',
  heart: 'Heart',
  feather: 'Burning eye',
  furnace: 'Furnace',
  phoenix: 'Firebird',
  ember: 'Ember',
  battery: 'Battery',
  projector: 'Projector',
  reactor: 'Reactor',
}

export const GIANT_NAMES: Record<GiantKind, string> = { bonebreaker: 'Bonebreaker', marabou: 'Marabou', meridian: 'Meridian', hunger: 'The Hunger' }

/** One and several of everybody who flies in a squad, the smallest first. */
const COUNTED: Record<'vulture' | 'condor' | WarshipKind, [one: string, several: string]> = {
  vulture: ['a vulture', 'vultures'],
  condor: ['a condor', 'condors'],
  lancet: ['a lancet', 'lancets'],
  cleaver: ['a cleaver', 'cleavers'],
  spinnaker: ['a spinnaker', 'spinnakers'],
  anvil: ['an anvil', 'anvils'],
}
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']

/** For example "Two vultures and a condor". */
export function describeCrew(kinds: ShipKind[]): string {
  const parts = Object.entries(COUNTED).flatMap(([kind, [one, several]]) => {
    const count = kinds.filter((other) => other === kind).length
    return count === 0 ? [] : [count === 1 ? one : `${NUMBERS[count]} ${several}`]
  })
  const sentence = parts.join(' and ')
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

export const thousands = (value: number): string => String(value).replace(/\B(?=(\d{3})+$)/g, ',')

/** For those who listen to the page. On screen the sign of a cut diamond stands for the currency. */
export const formatMoney = (carats: number): string => `${thousands(carats)} ${carats === 1 ? 'carat' : 'carats'}`

/** Minutes and seconds, for example 2:05. */
export function formatClock(seconds: number): string {
  const whole = Math.ceil(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** How long something is away that comes around once an hour. */
export function formatWait(seconds: number): string {
  const minutes = Math.ceil(seconds / 60)
  return minutes < 60 ? `in ${minutes} min` : `in ${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

export const formatDistance = (meters: number): string => (meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} km`)

/**
 * Systems are drawn at a fraction of their true size, otherwise every jump would
 * lead through hours of darkness. Pilots read the distances they stand for.
 */
export const formatSystemDistance = (kilometers: number): string => `${thousands(Math.round(kilometers / 10))} million km`

/** Distances between the stars come in thousands of light years. */
export const formatLightYears = (lightYears: number): string => `${thousands(Math.round(lightYears * 10) * 100)} light years`

interface Announcement {
  title: string
  detail: string
}

/** The Firebird tells his story in stages. The ones that are missing here speak for themselves. */
export const RAID_NEWS: Partial<Record<RaidStage, Announcement>> = {
  waking: { title: 'The Firebird wakes', detail: 'Put out the eyes on its wings.' },
  opening: { title: 'The furnace is open', detail: 'Nothing covers its heart any more.' },
  falling: { title: 'The Firebird falls', detail: '' },
  phoenix: { title: 'Reborn', detail: 'Smaller, faster and furious.' },
  won: { title: 'The Firebird is beaten', detail: 'It has left something in the ashes.' },
}

/** After a lost fight only the current stage starts over. */
export const RAID_RETRIED: Partial<Record<RaidStage, string>> = {
  feathers: 'Its eyes are burning again.',
  heart: 'Its furnace has cooled down.',
  phoenix: 'It has caught its breath.',
}

export const PERIL_TEXTS: Record<Peril, string> = {
  nova: 'Hide behind a piece of the gate',
  shaded: 'You are in the shade. Stay there.',
  cage: 'Get out of the cage',
  dash: 'Here it comes. Break away!',
  rings: 'Fly through the middle of the rings',
  embers: 'Shoot the embers before it eats them',
  stunned: 'It hit the wreckage. Shoot!',
}

export const TEXT = {
  hud: {
    destroyed: 'Ship destroyed',
    destroyedDetail: 'Your cargo is adrift. Come back for it.',
    respawn: (seconds: number) => `New one in ${seconds} s`,
    pirates: 'Pirates',
    shieldDown: 'Shield is down',
    boostEmpty: 'Out of energy. Let go of boost to recharge.',
    heat: 'The star is burning you. Hide behind a rock.',
    holdFull: 'The cargo hold is full.',
    speedUnit: 'm/s',
    carats: 'carats',
    xp: 'xp',
    count: (done: number, total: number) => `${done} of ${total}`,
    hold: (stowed: number, room: number) => (stowed >= room ? 'Hold is full' : `Hold ${stowed} of ${room}`),
    level: (level: number) => `Level ${level}`,
    levelDetail: 'Tougher hull, stronger shield and guns.',
    unlocked: (parts: string) => `New in the workshop: ${parts}`,
    questDone: 'Done',
    gateLit: 'The gate is lit',
    gateDetail: 'For the first time in two hundred years',
    giantDetail: 'Knock out the generators, then aim for the heart.',
    heartExposed: 'The heart is open',
    giantDestroyed: (giant: string) => `${giant} in pieces`,
    giantLoot: 'Pick up what is left of it.',
    aligning: 'Jump charging',
    jumpKey: 'J',
    tradeKey: 'T',
    cancelJump: 'cancels the jump',
    jump: (place: string) => `Jump to ${place}`,
    gate: 'Through the gate',
  },
  raid: {
    boss: 'The Firebird',
    phase: (phase: number, count: number) => `Phase ${phase} of ${count}`,
    retry: 'Once more',
    refuge: 'Hide here',
    ashes: 'Wait. Something is moving in the ashes.',
    consolation: 'You already own everything it had.',
  },
  map: {
    galaxy: 'Galaxy',
    system: (name: string) => `Back to ${name}`,
    jump: 'Jump',
    hyperjump: 'Hyperjump',
    fly: 'Through the gate',
    enter: 'Look closer',
    here: 'You are here',
    quest: 'Your quest leads here',
    freighter: 'A Marabou was spotted here',
    sealed: 'No drive reaches this place. The only way in is a gate that nobody has lit yet.',
    throughGate: 'No drive reaches this place, only the gate in the harbor of the Jewel Box.',
    find: 'Find',
    planet: 'Planet',
    planets: 'Planets',
    danger: 'Pirates',
    navy: (side: string) => `${side} navy`,
    owner: 'Held by',
    home: 'Home of',
    nextBattle: 'Next battle',
    battle: (minutes: number) => `The fleets fight here for another ${minutes} min.`,
    battleWon: 'You have won here. The fight goes on for practice.',
    join: 'Join the battle',
    calm: 'none',
    raids: 'raids only',
    dangerLevel: (level: number) => `level ${level}`,
    dangerLevels: (from: number, to: number) => (from === to ? `level ${from}` : `level ${from} to ${to}`),
    distance: 'Distance',
    station: 'Station',
    prices: 'What the station pays for a piece',
    close: 'Back to the ship',
  },
  hangar: {
    changeSide: 'Change sides',
    roles: { ironclad: 'Armored cruiser', saturn: 'Ring ship', obelisk: 'Flying fortress', kraken: 'One of a kind' },
    role: (role: string, level: number) => `${role}, level ${level}`,
    start: 'Take off',
    rotate: 'Turn your phone and fly',
    startPortrait: 'Fly upright',
    loading: 'Preparing the ship',
    controlsTitle: 'Controls',
    restart: 'Start the story over',
    restartConfirm: 'Really delete your progress, carats and parts?',
  },
  pause: {
    title: 'Paused',
    resume: 'Resume',
    toHangar: 'Back to the hangar',
    sound: 'Sound',
    sensitivity: 'Look speed',
    speeds: ['Slow', 'Normal', 'Fast'],
    invert: 'Look up by pulling down',
    hud: 'HUD',
    makers: { vela: 'Vela', mara: 'Mara' },
    on: 'On',
    off: 'Off',
  },
  touch: {
    fire: 'Shoot and mine',
    missile: 'Missile',
    boost: 'Boost',
    jump: 'Jump to the quest',
    camera: 'Switch the view',
    map: 'Map',
    pause: 'Pause',
  },
  keys: [
    ['Mouse', 'look around'],
    ['W S', 'fly where you look, back up'],
    ['A D', 'left and right'],
    ['Q E', 'down and up'],
    ['Shift', 'boost'],
    ['Left button', 'shoot and mine'],
    ['Right button', 'missile'],
    ['Wheel', 'closer and farther'],
    ['V', 'bridge'],
    ['R', 'keep flying'],
    ['J', 'jump to the quest'],
    ['B', 'jump to the battle'],
    ['M', 'map'],
    ['T', 'sell cargo'],
    ['Esc', 'pause'],
  ],
  errors: {
    title: 'The game could not start',
    noWebgl: 'This browser has WebGL 2 switched off. Try a current Chrome, Safari or Firefox with hardware acceleration enabled.',
    unknown: 'Something went wrong while loading. Try to reload the page.',
  },
} as const

