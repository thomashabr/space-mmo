import { WAR_TEXTS } from '../content/war.ts'
import { battleSign } from './battle-sign.ts'
import type { HudFrame } from './frame.ts'
import { html, TextValue } from './svg.ts'

/** One line below the quest: somewhere the fleets are fighting, and this key leads there. */
export class FrontLine {
  readonly element = html('button', 'front')
  private readonly words: TextValue

  constructor(onJoin: () => void) {
    const words = html('span', '')
    this.element.type = 'button'
    // While flying, the keyboard belongs to the ship.
    this.element.tabIndex = -1
    this.element.append(battleSign('front__sign'), words, html('kbd', 'key', WAR_TEXTS.warKey))
    this.element.addEventListener('click', onJoin)
    this.words = new TextValue(words)
  }

  update({ front }: HudFrame): void {
    this.element.classList.toggle('is-shown', front !== null)
    if (front) this.words.set(WAR_TEXTS.battle(front.place, Math.max(1, Math.round(front.left / 60))))
  }
}
