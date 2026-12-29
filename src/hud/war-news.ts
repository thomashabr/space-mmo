import { formatMoney, GIANT_NAMES, TEXT, thousands } from '../content/strings.ts'
import { ORDER_TEXTS, ORDERS, SIDES, TAUNTS, WAR_TEXTS } from '../content/war.ts'
import { PLACE_TEXTS } from '../content/galaxy.ts'
import { FLAGSHIPS } from '../sim/battle.ts'
import type { Faction, WarStage, World, WorldEvent } from '../sim/types.ts'
import { enemyOf } from '../sim/war.ts'
import type { FrontInfo, HudFrame, WarInfo } from './frame.ts'
import type { Notices } from './notices.ts'
import { pick, type Radio } from './radio.ts'

/** Seconds the channel has to be free before a commander calls somebody who is busy elsewhere. */
const CALL_AFTER = 9
/** Points one side has to be in front before anybody boasts about it. */
const LEAD = 70
/** From this share of the points on, the losing side gets nervous. */
const CRITICAL = 0.78

/** Lets the commanders of both sides talk about the battle. */
export class WarNews {
  private readonly radio: Radio
  private readonly notices: Notices
  /** The hour of the last call to arms. */
  private calledIn = 0
  private isAhead = false
  private isDesperate = false

  constructor(radio: Radio, notices: Notices) {
    this.radio = radio
    this.notices = notices
  }

  react(event: WorldEvent, world: World, myId: number): void {
    const { war } = world
    if (!war) return
    switch (event.type) {
      case 'arrived':
        this.isAhead = this.isDesperate = false
        this.order(war.side, 'arrive')
        this.taunt(war.side, 'arrive')
        break
      case 'warStage':
        this.tell(event.stage, war.side)
        break
      case 'orderGiven':
        this.radio.say(ORDER_TEXTS[event.order].says[war.side], 0, SIDES[war.side].commander)
        break
      case 'orderClosed': {
        const { done, failed } = ORDER_TEXTS[event.order]
        this.notices.announce(event.hasWon ? done : failed, WAR_TEXTS.points(event.hasWon ? war.side : enemyOf(war.side), event.points))
        break
      }
      case 'heartExposed':
        this.notices.announce(WAR_TEXTS.reactorOpen, '')
        break
      case 'giantLeft':
        if (event.kind === FLAGSHIPS[enemyOf(war.side)]) this.notices.announce(WAR_TEXTS.escaped(GIANT_NAMES[event.kind]), WAR_TEXTS.escapedDetail)
        break
      case 'warPaid': {
        if (event.shipId !== myId) break
        const title = !event.hasWon ? WAR_TEXTS.lost(war.system) : event.isFirst ? WAR_TEXTS.won(war.system) : WAR_TEXTS.again
        this.notices.announce(title, `${formatMoney(event.money)}, ${thousands(event.xp)} ${TEXT.hud.xp}`)
        break
      }
    }
  }

  update({ war, front }: HudFrame): void {
    if (war) this.comment(war)
    else if (front) this.call(front)
  }

  /** The first words of a commander to somebody new. */
  welcome(side: Faction, delay: number): void {
    this.radio.say(pick(ORDERS[side].welcome), delay, SIDES[side].commander)
  }

  private tell(stage: WarStage, side: Faction): void {
    if (stage === 'clash') return
    if (stage === 'breach') this.notices.announce(WAR_TEXTS.shieldDown, WAR_TEXTS.shieldDownDetail)
    this.radio.clear()
    this.order(side, stage)
    this.taunt(side, stage)
  }

  /** Whoever is in front has something to say about it, but only when that changes. */
  private comment({ stage, side, ours, theirs }: WarInfo): void {
    if (stage !== 'clash') return
    if (!this.isAhead && ours.score > theirs.score + LEAD) {
      this.isAhead = true
      this.order(side, 'ahead')
      this.taunt(side, 'ahead')
    } else if (this.isAhead && theirs.score > ours.score + LEAD) this.isAhead = false
    if (this.isDesperate || theirs.share < CRITICAL || this.isAhead) return
    this.isDesperate = true
    this.taunt(side, 'desperate')
    this.order(side, 'desperate')
  }

  private call({ hour, side, place }: FrontInfo): void {
    if (this.calledIn === hour) return
    if (this.radio.chat(pick(ORDERS[side].call)(PLACE_TEXTS[place].name), SIDES[side].commander, CALL_AFTER)) this.calledIn = hour
  }

  private order(side: Faction, moment: Exclude<keyof (typeof ORDERS)[Faction], 'call'>): void {
    this.radio.say(pick(ORDERS[side][moment]), 0, SIDES[side].commander)
  }

  private taunt(side: Faction, moment: keyof (typeof TAUNTS)[Faction]): void {
    const enemy = enemyOf(side)
    this.radio.say(pick(TAUNTS[enemy][moment]), 0, SIDES[enemy].commander, 'hostile')
  }
}
