import { GREETINGS } from '../content/story.ts'
import { systemOf } from '../sim/atlas.ts'
import type { SystemId, World, WorldEvent } from '../sim/types.ts'
import { pick, type Radio } from './radio.ts'

/** Seconds. The name of the place is read first. */
const DELAY = 2.8

/** The dispatcher has a word about every system, but nobody wants to hear it on each visit. */
export class Greetings {
  private readonly radio: Radio
  private readonly greeted = new Set<SystemId>()

  constructor(radio: Radio) {
    this.radio = radio
  }

  react(event: WorldEvent, { war }: World, myId: number): void {
    // On a battlefield the commanders do the talking.
    if (event.type !== 'arrived' || event.shipId !== myId || war) return
    const system = systemOf(event.place)
    const lines = GREETINGS[system]
    if (!lines || this.greeted.has(system)) return
    this.greeted.add(system)
    this.radio.say(pick(lines), DELAY)
  }
}
