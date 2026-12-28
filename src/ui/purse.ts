import { formatMoney, thousands } from '../content/strings.ts'
import { moneySign } from '../hud/money-sign.ts'
import { html } from '../hud/svg.ts'

const COUNT_SECONDS = 0.7
const easeOut = (t: number): number => 1 - (1 - t) ** 3

/** A price next to its sign. */
export const priceTag = (carats: number, className = 'price'): HTMLElement => {
  const tag = html('span', className, moneySign(), thousands(carats))
  tag.setAttribute('aria-label', formatMoney(carats))
  return tag
}

/** What the pilot owns. It counts to the new sum, so that one can see money come and go. */
export class Purse {
  readonly element: HTMLElement
  private readonly digits = html('span', 'purse__digits')
  private shown: number | null = null
  private animation = 0

  constructor() {
    this.element = html('p', 'purse', moneySign(), this.digits)
  }

  show(carats: number): void {
    cancelAnimationFrame(this.animation)
    this.element.setAttribute('aria-label', formatMoney(carats))
    const from = this.shown
    if (from === null || from === carats || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.write(carats)
      return
    }
    const start = performance.now()
    const count = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / 1000 / COUNT_SECONDS)
      this.write(Math.round(from + (carats - from) * easeOut(t)))
      if (t < 1) this.animation = requestAnimationFrame(count)
    }
    this.animation = requestAnimationFrame(count)
  }

  private write(carats: number): void {
    this.shown = carats
    this.digits.textContent = thousands(carats)
  }
}
