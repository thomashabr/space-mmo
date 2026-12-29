// The war in words: who the two sides are, what their commanders say and how the news
// sounds. Who owns what and how a battle is won is written in src/sim/war.ts and battle.ts.

import type { Faction, OrderKind, SystemId } from '../sim/types.ts'
import { ONDINE, RUSK, type Speaker } from './cast.ts'
import { PLACE_TEXTS, SYSTEM_TEXTS } from './galaxy.ts'

interface Side {
  name: string
  commander: Speaker
  /** On the screen where a pilot chooses. */
  detail: string
  quote: string
  flagship: string
  /** On the button. */
  join: string
}

export const SIDES: Record<Faction, Side> = {
  vela: {
    name: 'Vela',
    commander: ONDINE,
    detail: 'Quick ships, strong shields, perfect posture.',
    quote: 'The galaxy is an instrument, pilot. Somebody has to keep it in tune.',
    flagship: 'A city hanging from its own keel',
    join: 'Fly for Vela',
  },
  mara: {
    name: 'Mara',
    commander: RUSK,
    detail: 'Thick iron, big guns, and always one more ship.',
    quote: 'They polish theirs. We win with ours. Any questions?',
    flagship: 'Forty years of fire in one mouth',
    join: 'Fly for Mara',
  },
}

/** What a commander says at one moment of the war. One line of each list is picked at random. */
interface Lines {
  /** Right after somebody has joined. */
  welcome: string[]
  /** Somewhere else, as long as the fleets are fighting. The gap is for the battlefield. */
  call: ((place: string) => string)[]
  arrive: string[]
  ahead: string[]
  /** The other side is about to win. */
  desperate: string[]
  /** The shield of the other flagship is down. */
  breach: string[]
  won: string[]
  lost: string[]
}

/** The same moments, but this commander is on the other side. `won` means that the pilot has won. */
type Taunts = Pick<Lines, 'arrive' | 'ahead' | 'desperate' | 'breach' | 'won' | 'lost'>

export const ORDERS: Record<Faction, Lines> = {
  vela: {
    welcome: ['Welcome to Vela, pilot. Sit up straight and try not to scratch anything.'],
    call: [
      (place) => `The fleets have met at ${place}, pilot. We would play better with you.`,
      (place) => `${place} needs you. Come as you are, but come quickly.`,
    ],
    arrive: ['You are late, and very welcome. Their small ships first.', 'Stay close to the Meridian until you have your bearings.'],
    ahead: ['They are out of step. Do not let them find it again.', 'Beautiful. Keep that rhythm.'],
    desperate: ['We are losing ships faster than I can name them. Do something, pilot.'],
    breach: ['Their shield is down. All the projectors, then the reactor. Quickly, please.'],
    won: ['Silence. Listen to it, pilot. You have earned it.', 'It is ours again. Thank you, pilot.'],
    lost: ['We withdraw. Nobody says a word.', 'Let them have the noise. We will be back.'],
  },
  mara: {
    welcome: ['Good choice! Grab a wrench. We do not polish here.'],
    call: [
      (place) => `Hey, pilot! We are having a fight at ${place} and you are missing it!`,
      (place) => `${place} is on fire, and I want you to help me make it worse!`,
    ],
    arrive: ['There you are! See those shiny things? Break them.', 'Good, somebody who can steer. Get in there!'],
    ahead: ['They are sweating! Keep hitting them!', 'That is the stuff! Again!'],
    desperate: ['We are bleeding here, pilot! Do something stupid!'],
    breach: ['Their shield popped! Smash the projectors, then stuff something into that reactor!'],
    won: ['HA! Put the kettle on, we own a system!', 'Somebody write this down. We won!'],
    lost: ['Pull back! We eat them tomorrow.', 'Out! Everybody out! And not a word about this.'],
  },
}

export const TAUNTS: Record<Faction, Taunts> = {
  vela: {
    arrive: ['Do turn around, pilot. This will be over shortly.', 'Another snack for The Hunger. How predictable.'],
    ahead: ['That one is better than the rest. How inconvenient.', 'Adjust. Everybody, adjust!'],
    desperate: ['You fight the way you build. Loudly.', 'I had expected more of a challenge.'],
    breach: ['The shield? That is not possible. We calculated this.'],
    won: ['Enjoy it while it lasts. It never lasts.', 'We are leaving. With dignity.'],
    lost: ['Order is restored. Do clean up behind you.'],
  },
  mara: {
    arrive: ['A whole city, gift-wrapped. You should not have.', 'Look at that, they sent somebody new. Fry them first!'],
    ahead: ['Who is that one? Somebody scratch that one!', 'You are starting to annoy me, shiny.'],
    desperate: ['Hear that? That is your paint coming off.', 'Is that everything you brought?'],
    breach: ['Who switched the shield off? WHO SWITCHED THE SHIELD OFF?'],
    won: ['Fine! Keep it! I never liked the place.', 'That was my good ship!'],
    lost: ['And that, ladies and gentlemen, was lunch.', 'Go home and polish something!'],
  },
}

interface OrderText {
  /** Below the clock, as something to do. */
  title: string
  /** Next to the mark in space. */
  mark: string
  done: string
  failed: string
  says: Record<Faction, string>
}

/** What a commander asks for in the middle of a battle. */
export const ORDER_TEXTS: Record<OrderKind, OrderText> = {
  bombers: {
    title: 'Stop the bombers',
    mark: 'Bomber',
    done: 'The bombers are down',
    failed: 'The bombers got through',
    says: {
      vela: 'Heavy ships on their way to the Meridian. They must not arrive, pilot.',
      mara: 'They are going for The Hunger! Get those fat ones before they get us!',
    },
  },
  ace: {
    title: 'Beat their ace',
    mark: 'Ace',
    done: 'Their ace is beaten',
    failed: 'Their ace got away',
    says: {
      vela: 'That one is their best. They have come for you, I am afraid.',
      mara: 'See that show-off? Nobody ever hit that one. You go first!',
    },
  },
  rescue: {
    title: 'Cover the damaged ship',
    mark: 'Needs cover',
    done: 'Our ship made it home',
    failed: 'We lost the damaged ship',
    says: {
      vela: 'One of ours is limping home. Would you keep them company?',
      mara: 'Our big one is falling apart out there! Keep those flies off it!',
    },
  },
}

const systemName = (system: SystemId): string => SYSTEM_TEXTS[system].name

export const WAR_TEXTS = {
  /** Above the clock. */
  clash: (system: SystemId) => `War for ${systemName(system)}`,
  breach: (flagship: string) => `Bring down ${flagship}`,
  falling: (flagship: string) => `${flagship} is breaking up`,
  won: (system: SystemId) => `${systemName(system)} is ours`,
  lost: (system: SystemId) => `${systemName(system)} is lost`,
  /** A victory that has been won before in the same hour. */
  again: 'Held once more',
  shieldDown: 'Their shield is down',
  shieldDownDetail: 'Knock out the projectors, then aim for the reactor.',
  reactorOpen: 'The reactor is open',
  escaped: (flagship: string) => `${flagship} got away`,
  escapedDetail: 'It will need a while to come back.',
  /** Next to the bar of the other side once its flagship can be hurt. */
  projectors: (count: number) => (count === 1 ? 'projector' : 'projectors'),
  noProjectors: 'Reactor open',
  /** Above the name of the other flagship. */
  sealed: 'Flagship, its shield falls with their score',
  prey: 'Flagship, loot for the whole wing',
  warKey: 'B',
  ordersLeft: (count: number) => `${count} left`,
  points: (side: Faction, points: number) => `${points} points for ${SIDES[side].name}`,
  /** Below the quest while the fleets are fighting somewhere else. */
  battle: (battlefield: keyof typeof PLACE_TEXTS, minutes: number) => `Battle at ${PLACE_TEXTS[battlefield].name}, ${minutes} min`,
} as const

export const ENLIST_TEXTS = {
  title: 'The galaxy is at war. Pick a side.',
  holds: 'Holds',
  flagship: 'Flagship',
  note: 'You can change sides in the city whenever you like.',
  back: 'Stay where I am',
} as const
