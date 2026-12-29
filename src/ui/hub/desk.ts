import { DESK_NAMES, type DeskId, HUB_TEXTS } from '../../content/hub.ts'
import { html, path, svg } from '../../hud/svg.ts'
import type { PilotState } from '../../sim/types.ts'

/** One room of the city, shown in the panel on the right. */
export interface Desk {
  readonly element: HTMLElement
  /** Somebody walks in. */
  open: (pilot: PilotState, id: DeskId) => void
  /** Money, parts or goods have changed. */
  refresh: () => void
}

/** Which way the arrow keys walk through a list. */
const STEPS: Partial<Record<string, number>> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }

/** Lets the arrow keys walk through the rows of a list, of which Tab only finds the chosen one. */
export function walkList(list: HTMLElement): void {
  list.setAttribute('role', 'radiogroup')
  list.addEventListener('keydown', (event) => {
    const step = STEPS[event.key]
    const rows = [...list.querySelectorAll<HTMLElement>('[role="radio"]')]
    const now = rows.findIndex((row) => row === document.activeElement)
    if (!step || now < 0) return
    event.preventDefault()
    const next = rows[(now + step + rows.length) % rows.length]
    next.click()
    next.focus()
  })
}

export const markRow = (row: HTMLElement, isChosen: boolean): void => {
  row.setAttribute('aria-checked', String(isChosen))
  row.tabIndex = isChosen ? 0 : -1
}

/** A row one can choose. */
export function choiceRow(className: string, onChoose: () => void, ...children: Node[]): HTMLButtonElement {
  const row = html('button', `row ${className}`, ...children)
  row.type = 'button'
  row.setAttribute('role', 'radio')
  row.addEventListener('click', onChoose)
  return row
}

interface RoomPlan {
  id: DeskId
  onClose: () => void
  list: readonly Node[]
  /** What is chosen in the list. */
  details: readonly Node[]
  /** What to do with it. Stays in sight however long everything else is. */
  button: HTMLElement
}

/** The frame all rooms share: a name and a way out on top, a list that scrolls, and at the bottom what to do. */
export function layDesk({ id, onClose, list, details, button }: RoomPlan): { element: HTMLElement; title: HTMLElement } {
  const title = html('h2', 'room__title', DESK_NAMES[id])
  const close = html('button', 'room__close', svg('svg', { viewBox: '-10 -10 20 20', 'aria-hidden': 'true' }, path('room__cross', 'M-6 -6L6 6M6 -6L-6 6')))
  close.type = 'button'
  close.setAttribute('aria-label', HUB_TEXTS.close)
  close.addEventListener('click', onClose)
  const content = html('div', 'room__content', html('header', 'room__head', title, close), html('div', 'room__list', ...list), html('div', 'room__details', ...details))
  return { element: html('section', 'room', content, html('footer', 'room__foot', button)), title }
}
