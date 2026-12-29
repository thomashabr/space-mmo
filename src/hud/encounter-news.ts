import { CLANS, ENCOUNTER_TEXTS, ENCOUNTERS } from '../content/encounters.ts'
import { formatMoney } from '../content/strings.ts'
import { PART_TEXTS } from '../content/workshop.ts'
import type { WorldEvent } from '../sim/types.ts'
import type { Notices } from './notices.ts'

/** Says what the pilot has run into. */
export class EncounterNews {
  private readonly notices: Notices

  constructor(notices: Notices) {
    this.notices = notices
  }

  react(event: WorldEvent, myId: number): void {
    switch (event.type) {
      case 'encountered': {
        const { title, detail } = ENCOUNTER_TEXTS[event.kind](CLANS[event.clan].name)
        this.notices.announce(title, detail)
        break
      }
      case 'bountyPaid':
        if (event.shipId === myId) this.notices.announce(ENCOUNTERS.bounty(CLANS[event.clan].captain), ENCOUNTERS.reward(formatMoney(event.money), event.plan && PART_TEXTS[event.plan].name))
        break
    }
  }
}
