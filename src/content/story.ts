// The story in words. Change anything here freely, the rules only know the ids.
// What each chapter asks for is written in src/sim/quests.ts.

import type { ChapterId, ContractId, Goal, Item, Quest, Salvage, SystemId } from '../sim/types.ts'
import { LANDMARK_NAMES, PLACE_TEXTS } from './galaxy.ts'

export const ITEM_NAMES: Record<Item | Salvage, string> = {
  iron: 'Iron',
  ice: 'Ice',
  glass: 'Glass',
  crystal: 'Crystals',
  nectar: 'Nectar',
  pearl: 'Pearls',
  cobalt: 'Cobalt',
  core: 'Navigation core',
  spark: 'Spark',
  scrap: 'Scrap',
  coil: 'Coils',
  seed: 'Star seeds',
}

interface QuestText {
  title: string
  goal: string
  /** What Vilma, the dispatcher of the harbor, says over the radio. */
  vilma: string
}

const CHAPTERS: Record<ChapterId, QuestText> = {
  gate: {
    title: 'The dead gate',
    goal: 'Fly to the old gate',
    vilma: 'Vilma here, from the harbor. Nobody has lit the gate behind the station for two hundred years. Go and take a closer look.',
  },
  iron: {
    title: 'Iron from the belt',
    goal: 'Mine iron in the Rust Belt',
    vilma: 'It is worse than it looked from my window. New parts need iron. The Rust Belt is full of it, and full of vultures too.',
  },
  ice: {
    title: 'Ice for the foundry',
    goal: "Mine ice in Amber's Rings",
    vilma: "The parts are being cast, but the foundry is overheating. It needs ice, and Amber's Rings are made of nothing else. Any station buys what you have left over.",
  },
  glass: {
    title: 'Glass from another star',
    goal: 'Mine glass on the Glass Shore',
    vilma: 'Next, the lens. Glass that clear only forms at a red star, so you will have to make a hyperjump. Out there your shield recharges only in the shade.',
  },
  core: {
    title: 'The last flight of the Albatross',
    goal: 'Take the navigation core from the wreck',
    vilma: 'The gate was steered by a navigation core. The last one was on the Albatross when she broke in two at the Quiet Edge. Look between the halves.',
  },
  spark: {
    title: 'The heart of the Bonebreaker',
    goal: 'Take the spark from the Bonebreaker',
    vilma: 'Nothing lights up without a spark, and the only one I know of burns in the chest of the Bonebreaker. Three generators protect it. Start with them.',
  },
  relight: {
    title: 'Light in the gate',
    goal: 'Bring all the parts to the gate',
    vilma: 'We have everything. Come to the gate and I will switch it on.',
  },
  firebird: {
    title: 'The Firebird',
    goal: 'Fly through the gate and beat the Firebird',
    vilma: 'On the other side is a graveyard of gates, and whatever burned them down still sleeps there. Take the best ship you can afford.',
  },
}

const CONTRACTS: Record<ContractId, (quest: Quest) => QuestText> = {
  delivery: ({ goal }) => ({
    title: 'Delivery',
    goal: `${goal.type === 'gather' ? ITEM_NAMES[goal.item] : ''}: ${PLACE_TEXTS[goal.place].name}`,
    vilma: 'Somebody has ordered material. You know how it goes.',
  }),
  patrol: ({ goal }) => ({
    title: 'Clear the way',
    goal: `Hostile patrol: ${PLACE_TEXTS[goal.place].name}`,
    vilma: 'Somebody is holding up our freighters out there. Let them hold up somebody else.',
  }),
  giant: ({ goal }) => ({
    title: 'Marabou on the horizon',
    goal: `Raid the freighter: ${PLACE_TEXTS[goal.place].name}`,
    vilma: 'The pirates move their loot on a ship called the Marabou, and we know where it is. The heart sits under the engines, behind a single generator.',
  }),
  raid: () => ({
    title: 'It is back',
    goal: 'Beat the Firebird again',
    vilma: 'The ashes behind the gate are glowing again. It always comes back, and it never comes with empty claws.',
  }),
}

export const textOf = (quest: Quest): QuestText =>
  quest.id in CHAPTERS ? CHAPTERS[quest.id as ChapterId] : CONTRACTS[quest.id as ContractId](quest)

/** What to look for once the pilot has arrived, in a word or two. */
export function nameOfGoal(goal: Goal): string {
  switch (goal.type) {
    case 'reach':
      return goal.landmark === 'station' ? PLACE_TEXTS[goal.place].name : LANDMARK_NAMES[goal.landmark]
    case 'relight':
      return LANDMARK_NAMES.gate
    case 'gather':
      return ITEM_NAMES[goal.item]
    case 'hunt':
      return 'Hostiles'
    case 'giant':
      return 'Weak spot'
    case 'raid':
      return 'Firebird'
  }
}

/** What Vilma has to say about a system when a pilot gets there. One line of each list is picked at random. */
export const GREETINGS: Partial<Record<SystemId, string[]>> = {
  campfire: ['You made it to Campfire. Warm your hands, but not for long. That star bites.', 'Campfire. Try the Teahouse. They have been pouring from the same pot for a century.'],
  nursery: ['That is the Nursery. Everything there is brand new, so please do not break it.'],
  lighthouse: ['You are at the Lighthouse. I can see that star from here, and I do not even have a window on that side.'],
  duet: ['Duet. Two suns, so you get two shadows. One of them may be a pirate.'],
  metronome: ['Metronome. That star has been dead for ages, and it is still more punctual than my freighters.'],
  birdcage: [
    'Birdcage. Somebody put a star in a cage, and nobody asked the star.',
    'That is the Birdcage. If you find the door open, you did not hear it from me.',
  ],
  aquarium: [
    'Aquarium. It only looks like water, so do not hold your breath. The pearls are real, though.',
    'You are in the Aquarium. The light comes from above, and nobody has ever been up there to ask why.',
  ],
  chinashop: [
    "China Shop. Everything out there is somebody's good set. If you break it, sell me the pieces.",
    'The China Shop. The sky broke once and they mended it with gold. I would have used tape.',
  ],
}

/** Said once, after the last chapter. */
export const EPILOGUE = 'It is quiet behind the gate, for the first time in two hundred years. It will be back, that is what the old charts say. Until then I have more work for you.'
