// Everything one can read inside the Chandelier: its desks, the goods they deal with and
// the captains on the trading floor.

import type { Item, Material, Salvage } from '../sim/types.ts'
import { ITEM_NAMES } from './story.ts'

export const MATERIAL_NAMES: Record<Material, string> = { plating: 'Plating', optics: 'Optics', coolant: 'Coolant' }
export const GOODS_NAMES: Record<Item | Salvage | Material, string> = { ...ITEM_NAMES, ...MATERIAL_NAMES }

/** The rooms of the city, in the order of the menu. The first four are slots of the ship. */
export const DESK_NAMES = {
  hull: 'Shipyard',
  gun: 'Guns',
  engine: 'Engines',
  coat: 'Paint',
  foundry: 'Foundry',
  market: 'Market',
  exchange: 'Exchange',
  pilot: 'Pilot',
} as const
export type DeskId = keyof typeof DESK_NAMES

export const HUB_TEXTS = {
  name: 'The Chandelier',
  menu: 'Places in the city',
  takeOff: 'Take off',
  close: 'Close',
  turnPhone: 'Turn your phone and fly',
  /** Behind the names in the menu. */
  level: (level: number) => `Level ${level}`,
  ready: (count: number) => `${count} ready`,
  offers: (count: number) => `${count} offers`,
  dock: 'Dock',
  dockName: 'Dock',
  dockDetail: 'Ships, parts, a foundry and a market',
  foundry: {
    detail: 'Bring ore, take home a ship. Whatever is built here is one rank better than from the shop.',
    refine: 'Melt all ore',
    nothing: 'No ore in the hold',
    build: 'Build',
    buyPlan: 'Buy blueprint',
    /** Below a part in the list. */
    noPlan: 'No blueprint',
    ready: 'Ready to build',
    share: (percent: number) => `${percent}\u00a0% there`,
    missing: 'Material is missing',
    planHint: 'Captains of pirates carry blueprints too.',
  },
  market: {
    detail: 'The city buys all day and pays well. Only a station that has run short of something pays more.',
    hold: 'In the hold',
    piece: 'A piece',
    sell: 'Sell',
    sellAll: 'Sell everything',
    empty: 'The hold is empty',
    reserved: 'What your quest asks for stays on board.',
  },
  exchange: {
    detail: 'Captains swap what they have for what they need. First come, first served.',
    next: (minutes: number) => `New offers in ${minutes} min`,
    gives: 'You get',
    wants: 'You give',
    have: (amount: string) => `You have ${amount}`,
    deal: 'Shake hands',
    done: 'Done',
    missing: 'You are short',
    carats: 'Carats',
    better: (percent: number) => (percent > 0 ? `${percent}\u00a0% above the usual` : percent < 0 ? `${-percent}\u00a0% below the usual` : 'The usual price'),
  },
  pilot: {
    side: 'Flies for',
    changeSide: 'Change sides',
    experience: 'Experience',
    quest: 'Next on the list',
    controls: 'Controls',
    restart: 'Start the story over',
    restartConfirm: 'Really delete your progress, carats and parts?',
  },
  keys: [
    ['Mouse', 'Look around'],
    ['W S', 'Fly where you look, back up'],
    ['A D', 'Left and right'],
    ['Q E', 'Down and up'],
    ['Shift', 'Boost'],
    ['Left button', 'Shoot and mine'],
    ['Right button', 'Missile'],
    ['Wheel', 'Closer and farther'],
    ['V', 'Bridge'],
    ['R', 'Keep flying'],
    ['C', 'Free flight, and stop'],
    ['J', 'Jump to the quest'],
    ['B', 'Jump to the battle'],
    ['M', 'Map'],
    ['T', 'Sell cargo, dock'],
    ['Esc', 'Pause'],
  ],
} as const

const CAPTAINS = [
  'Odile Marsh', 'Tibor Quill', 'Nan Ferro', 'Old Bastian', 'Suri Vance', 'Captain Plum', 'Ines Okoro', 'Little Gregor',
  'Wanda Frost', 'Kasimir Bell', 'Two-Hat Joe', 'Mirela Stone', 'Doctor Pike', 'Aunt Philippa', 'Ravi Lund', 'Greta Nought',
] as const
/** There are as many of them as one likes, and the same number is always the same person. */
export const captainName = (captain: number): string => CAPTAINS[captain % CAPTAINS.length]
