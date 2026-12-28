// Names of everything the workshop knows and one sentence about each.
// What the parts do and what they cost is written in src/sim/parts.ts.

import type { PartId, Slot } from '../sim/types.ts'

export const SLOT_NAMES: Record<Slot, string> = { hull: 'Ship', gun: 'Guns', engine: 'Engines', coat: 'Paint' }

export const PART_TEXTS: Record<PartId, { name: string; detail: string }> = {
  ironclad: { name: 'Ironclad', detail: 'Two jaws around a cannon and a deck full of turrets. Room for 40 pieces of cargo.' },
  saturn: { name: 'Saturn', detail: 'A slim body in a glowing ring. Quick on its feet, thin on armor. Room for 30 pieces.' },
  obelisk: { name: 'Obelisk', detail: 'A tower that flies standing up and shrugs off nearly everything. Room for 90 pieces.' },
  kraken: { name: 'Kraken', detail: 'Five arms around a small star. Nobody has ever met two of them. Room for 120 pieces.' },

  hail: { name: 'Hail', detail: 'A dense stream of small bolts. Forgives sloppy aim.' },
  cloudburst: { name: 'Cloudburst', detail: 'One shot, a whole volley. Tears metal up close and only drizzles from afar.' },
  thunder: { name: 'Thunder', detail: 'Slow shells that burst around the target too. Made for turrets and whole packs.' },
  lightning: { name: 'Lightning', detail: 'It hits before you blink, and half of it goes right through shields.' },
  balllightning: { name: 'Ball Lightning', detail: 'It drifts, finds its prey by itself and strikes everybody it passes.' },

  tradewind: { name: 'Trade Wind', detail: 'The reliable factory engine. A little of everything.' },
  whirlwind: { name: 'Whirlwind', detail: 'Swiveling nozzles. Takes turns that vultures overshoot.' },
  monsoon: { name: 'Monsoon', detail: 'A reactor that hardly ever runs dry. Shoot longer, boost longer.' },
  mistral: { name: 'Mistral', detail: 'Nothing in the galaxy is faster. It just needs more room to turn around.' },
  solarwind: { name: 'Solar Wind', detail: 'Never out of breath, and the shield mends itself while you boost.' },

  vela: { name: 'Factory', detail: 'The colors every ship leaves the shipyard with.' },
  mara: { name: 'Hazard', detail: 'Yellow and black, like everything that should not be touched.' },
  kingfisher: { name: 'Kingfisher', detail: 'Teal feathers from bow to stern and a flash of orange.' },
  midnight: { name: 'Midnight', detail: 'Matte black with the star chart of the first pilots.' },
  blueonion: { name: 'Blue Onion', detail: "Glazed porcelain with a blue pattern, like grandma's." },
  gold: { name: '24 Karat', detail: 'For somebody who already has everything.' },
  firebird: { name: 'Firebird', detail: 'Feathers that never stop glowing. Nobody can paint this, only win it.' },
}

export const WORKSHOP = {
  back: 'Back to the hangar',
  /** What the arcs around a part mean, in the order in which they are drawn. */
  traits: { armor: 'Armor', impact: 'Damage', reach: 'Range', cadence: 'Fire rate', speed: 'Speed', agility: 'Agility', energy: 'Energy' },
  onlyLooks: 'Paint changes nothing but the looks.',
  buy: 'Buy',
  mount: 'Mount',
  mounted: 'On the ship',
  /** With salvage from wrecks every part gets better, rank by rank. */
  improve: 'Improve to',
  perfect: 'Perfect',
  missing: 'Short by',
  fromLevel: 'From level',
  /** Not for sale. */
  trophy: 'Beat the Firebird',
  /** Below a part in the row. */
  onShip: 'mounted',
  inHangar: 'owned',
  toWin: 'raid only',
  /** Said when it comes out of the egg. */
  won: 'Mounted on your ship. Nobody sells this.',
  level: (level: number) => `level ${level}`,
  /** Rank 1 goes without saying. */
  rank: (rank: number) => ['', 'II', 'III', 'IV', 'V'][rank - 1] ?? '',
  recipe: 'It takes',
  /** Stations pay more, but one has to fly there. */
  sellCargo: 'Sell cargo to a courier for',
  /** Said by the dispatcher when the pilot has earned enough for something better. */
  offer: (part: string) => `You have the carats for the ${part}. The pause menu takes you to the hangar.`,
} as const
