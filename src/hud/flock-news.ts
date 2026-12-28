import { CALLS, FLOCK, NEWS, PATROL, traderName } from '../content/flock.ts'
import { PLACE_TEXTS } from '../content/galaxy.ts'
import { formatMoney } from '../content/strings.ts'
import { marketAt } from '../sim/market.ts'
import type { World, WorldEvent } from '../sim/types.ts'
import { buyerOf, crewOf, nameOf } from './flock-reader.ts'
import type { Notices } from './notices.ts'
import type { Radio } from './radio.ts'

/** Seconds the channel has to be free before a trader reports to the station. */
const IDLE_SECONDS = 24

const pick = (lines: readonly string[]): string => lines[Math.floor(Math.random() * lines.length)]

/** Lets the pilot hear what happens to the Flock. */
export class FlockNews {
  private readonly radio: Radio
  private readonly notices: Notices

  constructor(radio: Radio, notices: Notices) {
    this.radio = radio
    this.notices = notices
  }

  react(event: WorldEvent, world: World, myId: number): void {
    const { radio, notices } = this
    switch (event.type) {
      case 'maydayCalled':
        radio.interrupt(pick(CALLS.mayday), crewOf(world, event.shipId))
        break
      case 'traderSaved': {
        if (event.shipId !== myId) break
        const name = nameOf(world, event.traderId)
        if (!name) break
        notices.announce(NEWS.safe(name), NEWS.reward(formatMoney(event.pay)))
        radio.chat(pick(CALLS.saved), crewOf(world, event.traderId))
        break
      }
      case 'traderLost':
        radio.say(NEWS.lost(traderName(event.kind, event.callsign)))
        break
      case 'patrolAlerted':
        if (event.preyId !== myId) radio.chat(pick(CALLS.patrol), PATROL)
        break
      case 'flockHit':
        if (event.attackerId === myId) radio.chat(pick(CALLS.hit), crewOf(world, event.shipId))
        break
      case 'flockAngered':
        if (event.shipId !== myId) break
        notices.announce(FLOCK.wanted, FLOCK.wantedDetail)
        radio.interrupt(pick(CALLS.angered), PATROL, 'hostile')
        break
      case 'flockAppeased':
        if (event.shipId === myId) radio.say(pick(CALLS.appeased))
        break
      case 'cargoSold':
        if (event.shipId === myId) radio.chat(this.thank(event, world), buyerOf(world, event.buyerId))
        break
      case 'warped':
        this.greet(event.shipId, event.way === 'in', world)
        break
    }
  }

  private thank({ buyerId, sales }: Extract<WorldEvent, { type: 'cargoSold' }>, world: World): string {
    if (buyerId !== null) return pick(CALLS.soldToTrader)
    const { shortage } = marketAt(world, world.place) ?? {}
    return shortage && sales.some(({ item }) => item === shortage) ? NEWS.neededMost(shortage) : pick(CALLS.soldToStation)
  }

  /** A trader on its way to the dock says so, if nobody else has anything to say. */
  private greet(shipId: number, isArriving: boolean, world: World): void {
    const errand = world.errands[shipId]
    const name = nameOf(world, shipId)
    if (isArriving && name && errand.dock !== null) this.radio.chat(NEWS.arriving(PLACE_TEXTS[world.place].name, errand.cargo), crewOf(world, shipId), IDLE_SECONDS)
  }
}
