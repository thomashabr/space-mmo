import './loot.css'
import { PART_TEXTS, WORKSHOP } from '../content/workshop.ts'
import { html } from '../hud/svg.ts'
import type { PartId } from '../sim/types.ts'
import { createDial } from './part-dial.ts'

/** How long the part stays on the screen. */
export const REVEAL_SECONDS = 7.5

/** The moment a raid is all about: what was inside the egg. The ship keeps flying, so there is nothing to click away. */
export class LootReveal {
  readonly element = html('section', 'loot')

  constructor() {
    this.element.setAttribute('role', 'status')
    this.element.style.animationDuration = `${REVEAL_SECONDS}s`
    this.element.addEventListener('animationend', ({ target }) => target === this.element && this.element.classList.remove('is-shown'))
  }

  show(part: PartId): void {
    const { name, detail } = PART_TEXTS[part]
    this.element.replaceChildren(
      html('div', 'loot__part', createDial(part)),
      html('strong', 'loot__name', name),
      html('span', 'loot__detail', detail),
      html('span', 'loot__note', WORKSHOP.won),
    )
    this.element.classList.add('is-shown')
  }

  hide(): void {
    this.element.classList.remove('is-shown')
  }
}
