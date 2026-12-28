import './enlist.css'
import { SYSTEM_TEXTS } from '../content/galaxy.ts'
import { ENLIST_TEXTS, SIDES } from '../content/war.ts'
import { Hologram } from '../hud/hologram.ts'
import { html } from '../hud/svg.ts'
import type { Faction, PilotState } from '../sim/types.ts'
import { CAPITALS, FRONTS, ownerOf } from '../sim/war.ts'
import { sideMark } from './side-mark.ts'

const SIDES_IN_ORDER: readonly Faction[] = ['vela', 'mara']
/** Each commander appears in the color of their own ships, because nobody is an enemy yet. */
const TINTS: Record<Faction, string> = { vela: 'rgb(180, 225, 255)', mara: 'rgb(255, 210, 60)' }

export interface EnlistActions {
  join: (side: Faction) => void
  /** Only somebody who already has a side can close the screen without choosing. */
  close: () => void
}

interface SideCard {
  side: Faction
  element: HTMLElement
  hologram: Hologram
  holdings: HTMLElement
}

/** Two halves of the galaxy, and the pilot stands in the middle. */
export class Enlist {
  readonly element: HTMLElement
  private readonly cards: SideCard[]
  private readonly back: HTMLButtonElement
  private frame = 0
  private last = 0

  constructor(actions: EnlistActions) {
    this.cards = SIDES_IN_ORDER.map((side) => createCard(side, () => actions.join(side)))
    this.back = html('button', 'text-button enlist__back', ENLIST_TEXTS.back)
    this.back.type = 'button'
    this.back.addEventListener('click', actions.close)
    this.element = html(
      'section',
      'enlist',
      html('div', 'enlist__halves', ...this.cards.map(({ element }) => element)),
      html('header', 'enlist__head', html('h2', 'enlist__title', ENLIST_TEXTS.title)),
      html('footer', 'enlist__foot', html('p', 'enlist__note', ENLIST_TEXTS.note), this.back),
    )
    this.element.setAttribute('aria-label', ENLIST_TEXTS.title)
  }

  open({ faction, battles }: PilotState, now: number): void {
    this.back.hidden = faction === null
    for (const { side, element, hologram, holdings } of this.cards) {
      const won = FRONTS.filter(({ system }) => ownerOf(system, now, battles) === side).map(({ system }) => system)
      holdings.textContent = [CAPITALS[side], ...won].map((system) => SYSTEM_TEXTS[system].name).join(', ')
      element.classList.toggle('is-current', side === faction)
      hologram.show(SIDES[side].commander.face, TINTS[side])
    }
    this.last = 0
    if (!this.frame) this.frame = requestAnimationFrame(this.animate)
  }

  close(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private readonly animate = (time: number): void => {
    this.frame = requestAnimationFrame(this.animate)
    const dt = this.last ? Math.min(0.1, (time - this.last) / 1000) : 0
    this.last = time
    // The commanders take turns, as if they were interrupting each other.
    const speaker = Math.floor(time / 4200) % 2
    this.cards.forEach(({ hologram }, i) => hologram.update(dt, i === speaker))
  }
}

function createCard(side: Faction, onJoin: () => void): SideCard {
  const { name, commander, detail, quote, flagship, join } = SIDES[side]
  const hologram = new Hologram()
  const holdings = html('dd', '')
  const button = html('button', 'enlist__join', join)
  button.type = 'button'
  button.addEventListener('click', onJoin)
  const facts = html(
    'dl',
    'enlist__facts',
    html('div', '', html('dt', '', ENLIST_TEXTS.holds), holdings),
    html('div', '', html('dt', '', ENLIST_TEXTS.flagship), html('dd', '', flagship)),
  )
  const element = html(
    'article',
    'enlist__side',
    html('div', 'enlist__face', hologram.element),
    html(
      'div',
      'enlist__words',
      html('h3', 'enlist__name', sideMark(side), name),
      html('p', 'enlist__detail', detail),
      html('blockquote', 'enlist__quote', html('p', '', quote), html('cite', '', commander.name)),
      facts,
      button,
    ),
  )
  element.dataset.side = side
  return { side, element, hologram, holdings }
}
