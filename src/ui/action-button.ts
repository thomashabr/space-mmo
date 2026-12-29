import './action-button.css'
import { html, StyleValue } from '../hud/svg.ts'

export interface ActionState {
  label: string
  /** Stands at the other end of the button, a price for example. */
  value?: Node | string
  /** Something is still missing. The button fills up as far as the pilot has got, 0..1. */
  progress?: number
}

/** The one button a screen is about. Everything else on it is a quiet button or a row. */
export class ActionButton {
  readonly element: HTMLButtonElement
  private readonly label = html('span', 'action__label')
  private readonly value = html('span', 'action__value')
  private readonly progress: StyleValue
  private isReady = true

  constructor(onPress: () => void) {
    this.element = html('button', 'action', this.label, this.value)
    this.element.type = 'button'
    this.element.addEventListener('click', () => this.isReady && onPress())
    this.progress = new StyleValue(this.element, '--progress')
  }

  show({ label, value = '', progress }: ActionState): void {
    this.isReady = progress === undefined
    // A disabled button would drop the focus of the keyboard right after a purchase.
    this.element.setAttribute('aria-disabled', String(!this.isReady))
    this.label.textContent = label
    this.value.replaceChildren(value)
    this.progress.set(String(Math.min(1, progress ?? 0)))
  }
}

/** For everything that is not the main thing on a screen. */
export function quietButton(words: string, onPress: () => void, className = ''): HTMLButtonElement {
  const button = html('button', `quiet ${className}`.trim(), words)
  button.type = 'button'
  button.addEventListener('click', onPress)
  return button
}
