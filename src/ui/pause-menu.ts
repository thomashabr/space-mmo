import { TEXT } from '../content/strings.ts'
import type { Maker } from '../hud/hud.ts'
import { html } from '../hud/svg.ts'
import { SENSITIVITIES, type Settings } from '../settings.ts'
import { Purse } from './purse.ts'

export interface PauseActions {
  resume: () => void
  toHangar: () => void
  change: (settings: Settings) => void
}

const MAKERS: Maker[] = ['vela', 'mara']

export class PauseMenu {
  readonly element: HTMLElement
  private readonly resume: HTMLButtonElement
  private readonly purse = new Purse()
  private readonly settings: Settings
  private readonly actions: PauseActions

  constructor(settings: Settings, actions: PauseActions) {
    this.settings = settings
    this.actions = actions
    this.resume = html('button', 'pause__resume', TEXT.pause.resume)
    this.resume.type = 'button'
    this.resume.addEventListener('click', actions.resume)
    const leave = html('button', 'text-button', TEXT.pause.toHangar)
    leave.type = 'button'
    leave.addEventListener('click', actions.toHangar)
    this.element = html(
      'section',
      'pause',
      html(
        'div',
        'pause__card',
        html('h2', 'pause__title', TEXT.pause.title),
        this.resume,
        html(
          'div',
          'pause__options',
          this.choice(TEXT.pause.hud, MAKERS, (maker) => TEXT.pause.makers[maker], 'maker'),
          this.choice(TEXT.pause.sound, [true, false], onOff, 'sound'),
          this.choice(TEXT.pause.sensitivity, SENSITIVITIES, (value) => TEXT.pause.speeds[SENSITIVITIES.indexOf(value)], 'sensitivity'),
          this.choice(TEXT.pause.invert, [true, false], onOff, 'invertY'),
        ),
        html('div', 'pause__leave', leave, this.purse.element),
      ),
    )
  }

  open(money: number): void {
    this.purse.show(money)
    this.resume.focus({ preventScroll: true })
  }

  /** A row of mutually exclusive options. Changes apply at once and show behind the menu. */
  private choice<K extends keyof Settings>(
    label: string,
    options: Settings[K][],
    nameOf: (option: Settings[K]) => string,
    key: K,
  ): HTMLElement {
    const group = html('div', 'choice__options')
    group.setAttribute('role', 'radiogroup')
    group.setAttribute('aria-label', label)
    const buttons = options.map((option) => {
      const button = html('button', 'choice__option', nameOf(option))
      button.type = 'button'
      button.setAttribute('role', 'radio')
      button.addEventListener('click', () => {
        this.settings[key] = option
        mark()
        this.actions.change(this.settings)
      })
      return button
    })
    const mark = () => {
      for (const [i, button] of buttons.entries()) {
        button.setAttribute('aria-checked', String(options[i] === this.settings[key]))
      }
    }
    mark()
    group.append(...buttons)
    return html('div', 'choice', html('span', 'choice__label', label), group)
  }
}

const onOff = (on: boolean): string => (on ? TEXT.pause.on : TEXT.pause.off)
