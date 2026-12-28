// The Flock in words: what its ships are called and what their crews say over the radio.
// Who flies where and what they pay is written in src/sim.

import type { Ore, TraderKind } from '../sim/types.ts'
import type { Speaker } from './cast.ts'
import { ITEM_NAMES } from './story.ts'

/** Every name keeps its colors as long as there are twelve of each. */
const NAMES: Record<TraderKind, string[]> = {
  pelican: ['Dorothea', 'Old Martha', 'Penelope', 'Big Agnes', 'Theodora', 'Wanda', 'Clementine', 'Mrs. Bell', 'Ophelia', 'Marigold', 'Harriet', 'Ludmila'],
  magpie: ['Lucky Penny', 'Small Change', 'Finders Keepers', 'Spare Button', 'Teaspoon', 'Light Fingers', 'Tinsel', 'Petty Cash', 'Odd Earring', 'Second Hand', 'Bottle Cap', 'Shiny Side Up'],
}

export const traderName = (kind: TraderKind, callsign: number): string => NAMES[kind][callsign % NAMES[kind].length]

const inPassing = (ore: Ore): string => ITEM_NAMES[ore].toLowerCase()

/** What is heard on the radio. One line of each list is picked at random. */
export const CALLS = {
  /** A trader with pirates behind it. */
  mayday: [
    'Mayday! Pirates behind me, and I have nothing to shoot with.',
    'Help! They are after my cargo.',
    'Mayday, mayday! Can anybody hear me?',
    'I have vultures all over me. Somebody, please!',
  ],
  saved: [
    'I thought that was it. Thank you!',
    'You saved my ship. The first drink is on me.',
    'They are gone? They are gone! I owe you one.',
    'My mother will want to meet you.',
  ],
  /** The patrol has found pirates by itself. */
  patrol: ['Vultures. We will take care of them.', 'There they are. Kestrels, with me.', 'Not in our sky. Going in.'],
  /** Somebody has been hit by accident. */
  hit: ['Hey! Wrong target!', 'Careful, that was my paint!', 'Watch your fire, pilot.'],
  /** The same pilot again. */
  angered: ['That was no accident. All Kestrels, after that captain!'],
  /** The dispatcher. */
  appeased: ['I have talked to the patrol. They will let it go, once. Please stop shooting at my customers.'],
  /** Someone has bought the cargo. */
  soldToStation: ['Thank you. The cranes are on it.', 'That will keep us going for a while.', 'Just put it down anywhere.'],
  soldToTrader: ['A pleasure doing business.', 'Lovely. It goes right on top.', 'Sold! Tell nobody what I paid.'],
} as const

/** Lines with a name in them. */
export const NEWS = {
  arriving: (station: string, cargo: Ore) => `${station}, I am coming in with a load of ${inPassing(cargo)}.`,
  neededMost: (ore: Ore) => `${ITEM_NAMES[ore]}! We were down to the last crate.`,
  lost: (trader: string) => `We have lost ${trader}. Save what you can of the cargo.`,
  safe: (trader: string) => `${trader} is safe`,
  reward: (money: string) => `Your reward: ${money}`,
}

/** The crew behind the voice. */
export const PATROL: Speaker = { name: 'Patrol', role: 'The Flock', face: 'wing' }
export const skipperOf = (trader: string, ship: string): Speaker => ({ name: trader, role: ship, face: 'skipper' })

export const FLOCK = {
  patrol: 'Patrol',
  escort: 'Escort',
  load: (ship: string, cargo: Ore) => `${ship}, ${inPassing(cargo)}`,
  underAttack: (distance: string) => `under\u00a0attack, ${distance}`,
  /** Below the name of a station while there is something to sell. */
  buysCargo: (distance: string) => `buys cargo, ${distance}`,
  wanted: 'Wanted',
  wantedDetail: 'The Flock is after you, and nobody will trade with you.',
  wantedFor: (time: string) => `Wanted by the Flock for another ${time}`,
  /** On the board with the prices. */
  shortOf: (ore: Ore) => `Pays extra for ${inPassing(ore)}`,
  onTheWay: 'Buys on the way',
  sell: 'Sell',
  sold: 'Sold',
  sellFor: (money: string) => `Sell the cargo for ${money}`,
} as const
