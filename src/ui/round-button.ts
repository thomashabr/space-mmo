import { arc, Attribute, disc, html, path, svg } from '../hud/svg.ts'

const RIM = 92
const TOP = -90

export interface RoundButtonState {
  label: string
  /** A second, larger line. */
  value?: Node | string
  /** Something is still missing. The rim shows how much of the way is done, 0..1. */
  progress?: number
}

/** The main button of a screen is the gunsight from the HUD. It closes around the words when aimed at. */
export class RoundButton {
  readonly element: HTMLButtonElement
  private readonly words = html('span', 'round-button__words')
  private readonly progress: Attribute
  private isReady = true

  constructor(onPress: () => void) {
    const progress = path('round-button__progress')
    this.element = html(
      'button',
      'round-button',
      svg(
        'svg',
        { viewBox: '-100 -100 200 200', 'aria-hidden': 'true' },
        path('round-button__plate', disc(0, 0, RIM)),
        path('round-button__track', arc(RIM, 0, 360)),
        progress,
        path('round-button__sight', arc(RIM, 145, 215) + arc(RIM, -35, 35)),
      ),
      this.words,
    )
    this.element.type = 'button'
    this.element.addEventListener('click', () => this.isReady && onPress())
    this.progress = new Attribute(progress, 'd')
  }

  show({ label, value, progress }: RoundButtonState): void {
    this.isReady = progress === undefined
    // A disabled button would drop the focus of the keyboard right after a purchase.
    this.element.setAttribute('aria-disabled', String(!this.isReady))
    this.words.replaceChildren(html('span', 'round-button__label', label), ...(value === undefined ? [] : [createValue(value)]))
    this.progress.set(progress ? arc(RIM, TOP, TOP + 360 * Math.min(1, progress)) : '')
  }
}

function createValue(value: Node | string): HTMLElement {
  const element = html('b', 'round-button__value', value)
  element.style.setProperty('--length', String(element.textContent.length))
  return element
}
