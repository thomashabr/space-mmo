import type { EncounterKind, SystemId } from '../sim/types.ts'

// The pirates of every system and whatever else turns up between two places.
// Who flies what and how often it happens is written in src/sim/encounters.

export const CLANS: Record<SystemId, { name: string; captain: string }> = {
  jewelbox: { name: 'The Pawnbrokers', captain: 'Uncle Interest' },
  campfire: { name: 'The Moths', captain: 'Aunt Wick' },
  nursery: { name: 'The Big Kids', captain: 'Older Brother' },
  lighthouse: { name: 'The Wreckers', captain: 'Captain Low Tide' },
  duet: { name: 'The Hecklers', captain: 'The Critic' },
  metronome: { name: 'The Overtime', captain: 'Mister Half Past' },
  maw: { name: 'The Undertakers', captain: 'Last Word' },
  birdcage: { name: 'The Cats', captain: 'Lady Nine' },
  aquarium: { name: 'The Piranhas', captain: 'Big Appetite' },
  chinashop: { name: 'The Bulls', captain: 'Matador' },
}

interface EncounterText {
  /** What the sensors make of it from afar. They are not always right. */
  signal: string
  title: string
  detail: string
}

const DEBRIS = 'Debris, not moving'

export const ENCOUNTER_TEXTS: Record<EncounterKind, (clan: string) => EncounterText> = {
  ambush: (clan) => ({ signal: 'Something is coming closer', title: clan, detail: 'They have pulled you out of the rush' }),
  captain: (clan) => ({ signal: 'Something large is coming closer', title: clan, detail: 'Their captain is with them. There is a price on that head' }),
  mayday: (clan) => ({ signal: 'A distress call', title: 'Distress call', detail: `${clan} are after a trader` }),
  // It looks exactly like a hiding place, until it is too late.
  trap: (clan) => ({ signal: DEBRIS, title: 'A trap', detail: `${clan} have been waiting for somebody like you` }),
  convoy: () => ({ signal: 'Traders on their way', title: 'Convoy', detail: 'They buy cargo, if you catch up with them' }),
  cache: (clan) => ({ signal: DEBRIS, title: 'Hiding place', detail: `${clan} keep their loot here` }),
  drift: () => ({ signal: 'Something is floating there', title: 'Adrift', detail: 'Nobody seems to miss it' }),
  vein: () => ({ signal: 'Rocks full of ore', title: 'Rich rocks', detail: 'Nobody has been here before you' }),
  skirmish: () => ({ signal: 'Gunfire', title: 'Skirmish', detail: 'Two patrols have found each other' }),
  freighter: () => ({ signal: 'A very large shadow', title: 'Marabou', detail: 'The pirate freighter, far from any help' }),
}

export const ENCOUNTERS = {
  bounty: (captain: string) => `${captain} is history`,
  reward: (money: string, plan: string | null) => (plan ? `${money} and the blueprint of ${plan}` : `Bounty: ${money}`),
}
