import type { ChapterId, PilotState, Quest } from './types.ts'

// The story of the gate, chapter by chapter. The words belong to src/content.

export const STORY: readonly Quest[] = [
  { id: 'gate', goal: { type: 'reach', place: 'harbor', landmark: 'gate', range: 900 }, xp: 80, pay: 250 },
  { id: 'iron', goal: { type: 'gather', place: 'belt', item: 'iron', amount: 12 }, xp: 180, pay: 900 },
  { id: 'ice', goal: { type: 'gather', place: 'rings', item: 'ice', amount: 10 }, xp: 240, pay: 1400 },
  // The first trip to another star.
  { id: 'glass', goal: { type: 'gather', place: 'shore', item: 'glass', amount: 8 }, xp: 320, pay: 2000 },
  { id: 'core', goal: { type: 'gather', place: 'edge', item: 'core', amount: 1 }, xp: 380, pay: 2600 },
  { id: 'spark', goal: { type: 'gather', place: 'nest', item: 'spark', amount: 1 }, xp: 700, pay: 6000 },
  { id: 'relight', goal: { type: 'relight', place: 'harbor' }, xp: 900, pay: 9000 },
  { id: 'firebird', goal: { type: 'raid', place: 'graveyard' }, xp: 600, pay: 15000 },
]

export const questOf = (pilot: PilotState): Quest | null => STORY[pilot.chapter] ?? pilot.contract

/** Number of chapters that come before this one. */
export const chaptersBefore = (id: ChapterId): number => STORY.findIndex((quest) => quest.id === id)

export const isGateLit = (pilot: PilotState): boolean => pilot.chapter > chaptersBefore('relight')
