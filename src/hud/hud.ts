import './hud.css'
import './panels.css'
import './words.css'
import { PLACE_TEXTS } from '../content/galaxy.ts'
import { EPILOGUE, textOf } from '../content/story.ts'
import { describeCrew, formatMoney, GIANT_NAMES, RAID_NEWS, RAID_RETRIED, TEXT } from '../content/strings.ts'
import { SIDES } from '../content/war.ts'
import { PART_TEXTS, WORKSHOP } from '../content/workshop.ts'
import { unlockedAt } from '../sim/parts.ts'
import type { ChapterId, Faction, PartId, Quest, RaidStage, World, WorldEvent } from '../sim/types.ts'
import { Compass } from './compass.ts'
import { EncounterNews } from './encounter-news.ts'
import { FlockNews } from './flock-news.ts'
import { FoeMarks } from './foe-marks.ts'
import type { FoeMark, HudFrame } from './frame.ts'
import { FriendMarks } from './friend-marks.ts'
import { Gains } from './gains.ts'
import { GiantChart } from './giant-chart.ts'
import { Greetings } from './greetings.ts'
import { GuideMarker } from './guide-marker.ts'
import { GunPanel } from './gun-panel.ts'
import { Gunsight } from './gunsight.ts'
import { FrontLine } from './front-line.ts'
import { LevelLine } from './level-line.ts'
import { Notices } from './notices.ts'
import { OwnRing } from './own-ring.ts'
import { PriceBoard } from './price-board.ts'
import { QuestCard } from './quest-card.ts'
import { Radio } from './radio.ts'
import { RaidChart } from './raid-chart.ts'
import { RushReadout } from './rush-readout.ts'
import { SkyMarks } from './sky-marks.ts'
import { html, StyleValue } from './svg.ts'
import { TravelReadout } from './travel-readout.ts'
import { WarNews } from './war-news.ts'
import { FlagshipTag, WarPanel } from './war-panel.ts'

/** Every ship maker dresses the same components in its own look. See the tokens in hud.css. */
export type Maker = 'vela' | 'mara'

/** Radius of the ring as a share of the screen. It grows with the ship inside, but the gunsight always keeps its place. */
const RING = { least: 0.2, most: 0.265, bridge: 0.26 }
/** Smaller than this, nobody could read it. */
const LEAST_PIXELS = 84

function ringRadius({ girth, seat }: HudFrame): number {
  const room = Math.min(window.innerHeight, window.innerWidth * 0.88)
  const outside = Math.min(Math.max(girth, room * RING.least), room * RING.most)
  return Math.max(LEAST_PIXELS, outside + (room * RING.bridge - outside) * seat)
}

/** The dispatcher lets the applause fade before she talks about more work. */
const NEXT_QUEST_DELAY = 2.6
const LAST_CHAPTER: ChapterId = 'firebird'
/** For a moment it looks as if the Firebird was beaten. */
const ASHES_DELAY = 1.6

function describeLevel(level: number): string {
  const parts = unlockedAt(level).map((part) => PART_TEXTS[part].name)
  return parts.length > 0 ? TEXT.hud.unlocked(parts.join(', ')) : TEXT.hud.levelDetail
}

export class Hud {
  readonly element = html('div', 'hud')
  readonly radio = new Radio()
  private readonly ring = new OwnRing()
  private readonly foes = new FoeMarks()
  private readonly friends = new FriendMarks()
  private readonly guide = new GuideMarker()
  private readonly gunsight = new Gunsight()
  private readonly compass = new Compass()
  private readonly guns = new GunPanel()
  private readonly level = new LevelLine()
  private readonly gains = new Gains()
  private readonly giant = new GiantChart()
  private readonly raid = new RaidChart()
  private readonly quest = new QuestCard()
  private readonly travel = new TravelReadout()
  private readonly rush = new RushReadout()
  private readonly sky = new SkyMarks()
  private readonly notices = new Notices()
  private readonly encounters = new EncounterNews(this.notices)
  private readonly news = new FlockNews(this.radio, this.notices)
  private readonly warNews = new WarNews(this.radio, this.notices)
  private readonly greetings = new Greetings(this.radio)
  private readonly war = new WarPanel()
  private readonly flagship = new FlagshipTag()
  private readonly front: FrontLine
  private readonly prices: PriceBoard
  private readonly seat: StyleValue
  private readonly radius: StyleValue
  private frame: HudFrame | null = null

  constructor(maker: Maker, { trade, join }: { trade: () => void; join: () => void }) {
    this.prices = new PriceBoard(trade)
    this.front = new FrontLine(join)
    this.element.append(
      this.sky.element,
      this.friends.element,
      this.foes.element,
      this.flagship.element,
      this.guide.element,
      this.ring.element,
      ...this.gunsight.elements,
      this.compass.element,
      this.giant.element,
      this.raid.element,
      this.war.element,
      this.level.element,
      this.guns.element,
      html('div', 'mission', html('div', 'mission__orders', this.quest.element, this.front.element), this.radio.element),
      html('div', 'desk', this.gains.element, this.prices.element),
      this.travel.element,
      this.rush.element,
      ...this.notices.elements,
    )
    this.seat = new StyleValue(this.element, '--seat')
    this.radius = new StyleValue(this.element, '--r')
    this.setMaker(maker)
  }

  setMaker(maker: Maker): void {
    this.element.dataset.maker = maker
  }

  react(events: WorldEvent[], world: World, myId: number): void {
    for (const event of events) {
      this.news.react(event, world, myId)
      this.warNews.react(event, world, myId)
      this.greetings.react(event, world, myId)
      this.encounters.react(event, myId)
      switch (event.type) {
        case 'shipHit':
          if (event.attackerId === myId) this.gunsight.showHit(false)
          else if (event.shipId === myId) this.showWound(event.attackerId)
          break
        case 'shipDestroyed':
          if (event.shipId === myId) this.notices.announce(TEXT.hud.destroyed, TEXT.hud.destroyedDetail)
          else if (event.attackerId === myId) this.gunsight.showHit(true)
          break
        case 'enemiesAlerted':
          // Others call for help when it is their turn, and in a battle somebody is always after the pilot.
          if (event.preyId === myId && !world.war) this.notices.announce(event.faction ? SIDES[event.faction].name : TEXT.hud.pirates, describeCrew(event.kinds))
          break
        case 'cargoSold':
          if (event.shipId === myId) this.prices.close()
          break
        case 'collected':
          // Carats and experience are counted anyway.
          if (event.shipId === myId && event.item !== 'xp' && event.item !== 'carats') this.gains.collect(event.item, event.amount)
          break
        case 'arrived':
          this.notices.announce(PLACE_TEXTS[event.place].name, PLACE_TEXTS[event.place].detail)
          break
        case 'giantAlerted':
          this.notices.announce(GIANT_NAMES[event.kind], TEXT.hud.giantDetail)
          break
        case 'heartExposed':
          if (!world.war) this.notices.announce(TEXT.hud.heartExposed, '')
          break
        case 'giantDestroyed':
          this.notices.announce(TEXT.hud.giantDestroyed(GIANT_NAMES[event.kind]), TEXT.hud.giantLoot)
          break
        case 'raidStage':
          this.tellStage(event.stage)
          break
        case 'raidRetried':
          this.notices.announce(TEXT.raid.retry, RAID_RETRIED[event.stage] ?? '')
          break
        case 'spoilsTaken':
          if (event.shipId === myId && !event.part) this.notices.announce(formatMoney(event.money), TEXT.raid.consolation)
          break
        case 'levelUp':
          this.notices.announce(TEXT.hud.level(event.level), describeLevel(event.level))
          break
        case 'gateLit':
          this.notices.announce(TEXT.hud.gateLit, TEXT.hud.gateDetail)
          break
        case 'questFinished':
          this.quest.celebrate(textOf(event.quest).title, event.quest.pay)
          if (event.quest.id === LAST_CHAPTER) this.radio.say(EPILOGUE, NEXT_QUEST_DELAY)
          break
        case 'questStarted':
          this.brief(event.quest, NEXT_QUEST_DELAY)
          break
      }
    }
  }

  private tellStage(stage: RaidStage): void {
    const news = RAID_NEWS[stage]
    if (news) this.notices.announce(news.title, news.detail)
    if (stage === 'ashes') this.radio.say(TEXT.raid.ashes, ASHES_DELAY)
  }

  /** The dispatcher explains what to do. */
  brief(quest: Quest, delay: number): void {
    this.radio.say(textOf(quest).vilma, delay)
  }

  /** The dispatcher has noticed that the pilot can afford something better. */
  recommend(part: PartId): void {
    this.radio.say(WORKSHOP.offer(PART_TEXTS[part].name))
  }

  /** Somebody has chosen a side, and its commander says hello. */
  welcome(side: Faction, delay: number): void {
    this.warNews.welcome(side, delay)
  }

  /** Makes room for something larger than an announcement. */
  hold(seconds: number): void {
    this.notices.hold(seconds)
  }

  /** Leaves nothing of the previous flight behind. */
  clear(): void {
    this.radio.clear()
    this.gains.clear()
  }

  private showWound(attackerId: number | null): void {
    const attacker = this.frame?.foes.find((foe) => foe.id === attackerId)
    if (attacker) this.ring.showWound(this.angleTo(attacker))
  }

  /** On screen the attacker is seen from the ring itself, off screen only its direction is known. */
  private angleTo(foe: FoeMark): number {
    if (!foe.onScreen || !this.frame) return foe.angle
    const { ship } = this.frame
    return (Math.atan2(foe.y - ship.y, foe.x - ship.x) * 180) / Math.PI
  }

  update(frame: HudFrame, dt: number): void {
    this.frame = frame
    this.seat.set(frame.seat.toFixed(2))
    this.radius.set(`${Math.round(ringRadius(frame))}px`)
    const { classList } = this.element
    classList.toggle('is-dead', !frame.alive)
    classList.toggle('is-travelling', frame.travel !== null || frame.rush !== null)
    classList.toggle('is-rushing', frame.rush !== null && frame.rush.phase !== 'charge')
    classList.toggle('is-cruising', frame.travel?.phase === 'under way')
    classList.toggle('has-giant', frame.giant !== null)
    classList.toggle('has-raid', frame.raid !== null)
    classList.toggle('has-war', frame.war?.stage === 'clash' || frame.war?.stage === 'breach')
    this.ring.update(frame, dt)
    this.friends.update(frame)
    this.foes.update(frame)
    this.guide.update(frame)
    this.gunsight.update(frame, dt)
    this.compass.update(frame)
    this.guns.update(frame)
    this.level.update(frame)
    this.gains.update(frame, dt)
    this.giant.update(frame.giant)
    this.raid.update(frame)
    this.war.update(frame.war)
    this.flagship.update(frame)
    this.front.update(frame)
    this.warNews.update(frame)
    this.quest.update(frame, dt)
    this.prices.update(frame, dt)
    this.travel.update(frame)
    this.rush.update(frame)
    this.sky.update(frame)
    this.notices.update(frame, dt)
    this.radio.update(dt)
  }
}
