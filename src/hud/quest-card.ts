import { TEXT, thousands } from '../content/strings.ts'
import type { HudFrame } from './frame.ts'
import { questSign } from './guide-marker.ts'
import { html, StyleValue, TextValue } from './svg.ts'

const SHOW_DONE_SECONDS = 2.4

/** What to do right now, in the corner where nothing else happens. */
export class QuestCard {
  readonly element: HTMLElement
  private readonly progress: StyleValue
  private readonly title: TextValue
  private readonly goal: TextValue
  private readonly count: TextValue
  private readonly jump: TextValue
  private readonly jumpLine: HTMLElement
  private doneFor = 0

  constructor() {
    const title = html('b', 'quest__title')
    const progress = html('i', '')
    const goal = html('span', 'quest__goal')
    const count = html('span', 'quest__count')
    const jump = html('span', '')
    this.jumpLine = html('span', 'quest__jump', html('kbd', 'key', TEXT.hud.jumpKey), jump)
    this.element = html('div', 'quest', html('span', 'quest__head', questSign('quest__sign'), title), html('i', 'bar quest__progress', progress), html('span', 'quest__line', goal, count), this.jumpLine)
    this.progress = new StyleValue(progress, 'transform')
    this.title = new TextValue(title)
    this.goal = new TextValue(goal)
    this.count = new TextValue(count)
    this.jump = new TextValue(jump)
  }

  /** Lets the finished quest stand for a moment before the next one takes its place. */
  celebrate(title: string, pay: number): void {
    this.doneFor = SHOW_DONE_SECONDS
    this.title.set(title)
    this.goal.set(TEXT.hud.questDone)
    this.count.set(`+${thousands(pay)} ${TEXT.hud.carats}`)
    this.progress.set('scaleX(1)')
  }

  update({ quest, guide, travel }: HudFrame, dt: number): void {
    this.doneFor = Math.max(0, this.doneFor - dt)
    this.element.classList.toggle('is-done', this.doneFor > 0)
    this.element.classList.toggle('is-shown', quest !== null || this.doneFor > 0)
    const jumpTo = travel || this.doneFor > 0 ? null : (guide?.jumpTo ?? null)
    this.jumpLine.classList.toggle('is-shown', jumpTo !== null)
    if (jumpTo && guide) this.jump.set(TEXT.hud.jump(guide.title))
    if (!quest || this.doneFor > 0) return
    this.title.set(quest.title)
    this.goal.set(quest.goal)
    this.count.set(quest.count)
    this.progress.set(`scaleX(${quest.progress.toFixed(3)})`)
  }
}
