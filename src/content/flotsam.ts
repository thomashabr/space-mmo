import type { FlotsamKind } from '../sim/types.ts'

/** What a pilot reads about whatever floats in front of the crosshair. */
export const FLOTSAM_TEXTS: Record<FlotsamKind, { name: string; detail: string }> = {
  crate: { name: 'Cargo crate', detail: 'Contents may have shifted' },
  satellite: { name: 'Old satellite', detail: 'Still forecasting rain' },
  fuel: { name: 'Fuel tank', detail: 'Best shot at from far away' },
  pod: { name: 'Escape pod', detail: 'Empty. Good for them' },
  hulk: { name: 'Wreck', detail: 'It had one more flight in it' },

  jelly: { name: 'Star jelly', detail: 'Ninety percent light' },
  manta: { name: 'Void ray', detail: 'Never in a hurry' },
  comet: { name: 'Comet', detail: 'Make a wish, then make a profit' },
  snowflake: { name: 'Snowflake', detail: 'No two are alike' },

  lantern: { name: 'Paper lantern', detail: 'The party was last century' },
  gear: { name: 'Cogwheel', detail: 'Somewhere a clock runs late' },
  feather: { name: 'Feather', detail: 'Imagine the bird' },
  bell: { name: 'Bell', detail: 'Shoot it and listen' },
  dandelion: { name: 'Dandelion seed', detail: 'Somebody made a big wish' },
  bottle: { name: 'Ship in a bottle', detail: 'Do not ask how it got in there' },
  teacup: { name: 'Teacup', detail: 'Still warm' },
  plate: { name: 'Saucer', detail: 'The flying kind' },
  teapot: { name: 'Teapot', detail: 'Russell was right' },
  spoon: { name: 'Spoon', detail: 'So there is one after all' },
}
