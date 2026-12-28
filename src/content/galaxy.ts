// Names in the galaxy and one sentence about each. Where everything lies and what can
// happen there is written in src/sim/systems, what it looks like in looks.ts.

import type { LandmarkKind, PlaceId, PlanetId, SystemId } from '../sim/types.ts'

export const SYSTEM_TEXTS: Record<SystemId, { name: string; detail: string }> = {
  jewelbox: { name: 'Jewel Box', detail: 'Home. Five planets around a warm star.' },
  campfire: { name: 'Campfire', detail: 'A small red star that everybody huddles around.' },
  nursery: { name: 'Nursery', detail: 'A newborn star. Its planets are still being made.' },
  lighthouse: { name: 'Lighthouse', detail: 'A blue giant that shines across half the galaxy.' },
  duet: { name: 'Duet', detail: 'Two suns that have been dancing around each other forever.' },
  metronome: { name: 'Metronome', detail: 'A dead star that still keeps the beat.' },
  maw: { name: 'The Maw', detail: 'The black hole everything else turns around.' },
}

export const PLANET_NAMES: Record<PlanetId, string> = {
  obsidian: 'Obsidian',
  jade: 'Jade',
  carnelian: 'Carnelian',
  amber: 'Amber',
  opal: 'Opal',
  cinder: 'Cinder',
  kettle: 'Kettle',
  flint: 'Flint',
  marble: 'Marble',
  rattle: 'Rattle',
  driftwood: 'Driftwood',
  skerry: 'Skerry',
  foghorn: 'Foghorn',
  alto: 'Alto',
  basso: 'Basso',
  tick: 'Tick',
  tock: 'Tock',
}

/** Stations are called like the place they stand in. */
export const LANDMARK_NAMES: Record<Exclude<LandmarkKind, 'station'>, string> = { gate: 'Gate', wreck: 'Wreck' }

export const PLACE_TEXTS: Record<PlaceId, { name: string; detail: string }> = {
  harbor: { name: 'Harbor', detail: 'The station above Jade and an old gate' },
  belt: { name: 'Rust Belt', detail: 'Iron, dust and vultures' },
  rings: { name: "Amber's Rings", detail: 'A plain of ice all the way to the horizon' },
  forge: { name: 'The Forge', detail: 'Lava, glass and the sun within reach' },
  edge: { name: 'Quiet Edge', detail: 'Crystals and the wreck of the Albatross' },
  nest: { name: 'The Nest', detail: 'This is where the Bonebreaker circles' },

  teahouse: { name: 'Teahouse', detail: 'A small station that never closes' },
  shore: { name: 'Glass Shore', detail: 'Rocks that the red star has melted into glass' },
  quarry: { name: 'Quarry', detail: 'Iron for whoever gets here first' },
  tinderbox: { name: 'Tinderbox', detail: 'Dry, crowded and waiting for a spark' },

  sandbox: { name: 'Sandbox', detail: 'Iron and dust that may be a planet one day' },
  rattlerings: { name: "Rattle's Rings", detail: 'Fresh ice that has not settled yet' },

  reef: { name: 'Reef', detail: 'Crystals that have sunk many a ship' },
  fogbank: { name: 'Fogbank', detail: "Foghorn's rings, and nobody has seen the end of them" },
  driftfield: { name: 'Driftfield', detail: 'Iron washed up by a wind of light' },

  stage: { name: 'Stage', detail: 'Another Bonebreaker, and it loves an audience' },
  pit: { name: 'Orchestra Pit', detail: 'Crystals humming in the rings of Basso' },
  crescendo: { name: 'Crescendo', detail: 'It always gets louder here' },

  downbeat: { name: 'Downbeat', detail: 'So close to the pulsar that your teeth rattle' },
  silence: { name: 'Silence', detail: 'Glass, a wreck and the toughest pirates of all' },
  offbeat: { name: 'Offbeat', detail: 'Nobody here agrees with the pulsar' },

  graveyard: { name: 'Graveyard of Gates', detail: 'Something is asleep in the largest one' },
}
