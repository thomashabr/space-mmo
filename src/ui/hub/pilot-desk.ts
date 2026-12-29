import { HUB_TEXTS } from '../../content/hub.ts'
import { textOf } from '../../content/story.ts'
import { thousands } from '../../content/strings.ts'
import { SIDES } from '../../content/war.ts'
import { goodsCount } from '../../hud/loot-signs.ts'
import { html } from '../../hud/svg.ts'
import { hasProgress } from '../../save.ts'
import { SALVAGE } from '../../sim/parts.ts'
import { levelOf } from '../../sim/pilot.ts'
import { questOf } from '../../sim/quests.ts'
import type { PilotState } from '../../sim/types.ts'
import { quietButton } from '../action-button.ts'
import { sideMark } from '../side-mark.ts'
import { type Desk, layDesk } from './desk.ts'

export interface PilotActions {
  close: () => void
  /** Lets the pilot choose the other side. */
  changeSide: () => void
  /** Throws all progress away. */
  restart: () => void
}

const TEXTS = HUB_TEXTS.pilot

const fact = (label: string, ...content: Node[]): HTMLElement => html('div', 'fact', html('span', 'fact__label', label), ...content)

/** Who is flying, for whom, and how. */
export class PilotDesk implements Desk {
  readonly element: HTMLElement
  private readonly side = html('b', 'fact__value')
  private readonly level = html('b', 'fact__value')
  private readonly bar = html('i', '')
  private readonly stock = html('p', 'fact__goods')
  private readonly quest = html('b', 'fact__value')
  private readonly goal = html('span', 'fact__note')
  private readonly restart: HTMLButtonElement
  private pilot: PilotState | null = null
  /** Nobody should lose their progress by a slip, so the button asks once more. */
  private isSure = false

  constructor(actions: PilotActions) {
    this.restart = quietButton(TEXTS.restart, () => {
      if (this.isSure) actions.restart()
      else this.askAgain(true)
    })
    this.restart.addEventListener('blur', () => this.askAgain(false))
    const keys = html('dl', 'keys', ...HUB_TEXTS.keys.map(([key, action]) => html('div', 'keys__row', html('dt', '', key), html('dd', '', action))))
    this.element = layDesk({
      id: 'pilot',
      onClose: actions.close,
      list: [
        fact(TEXTS.side, this.side, quietButton(TEXTS.changeSide, actions.changeSide, 'quiet--small')),
        fact(TEXTS.experience, this.level, html('span', 'meter', this.bar)),
        this.stock,
        fact(TEXTS.quest, this.quest, this.goal),
        html('div', 'fact fact--keys', html('span', 'fact__label', TEXTS.controls), keys),
      ],
      details: [],
      button: this.restart,
    }).element
  }

  open(pilot: PilotState): void {
    this.pilot = pilot
    this.askAgain(false)
    this.refresh()
  }

  refresh(): void {
    const { pilot } = this
    if (!pilot) return
    if (pilot.faction) this.side.replaceChildren(sideMark(pilot.faction), SIDES[pilot.faction].name)
    const { level, share } = levelOf(pilot.xp)
    this.level.textContent = HUB_TEXTS.level(level)
    this.bar.style.scale = `${share} 1`
    this.stock.replaceChildren(...SALVAGE.map((item) => goodsCount(item, thousands(pilot.stock[item]))))
    const quest = questOf(pilot)
    if (quest) {
      const { title, goal } = textOf(quest)
      this.quest.textContent = title
      this.goal.textContent = goal
    }
    this.restart.hidden = !hasProgress(pilot)
  }

  private askAgain(isSure: boolean): void {
    this.isSure = isSure
    this.restart.textContent = isSure ? TEXTS.restartConfirm : TEXTS.restart
  }
}
