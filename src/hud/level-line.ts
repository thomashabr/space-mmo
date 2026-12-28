import type { HudFrame } from './frame.ts'
import { html, StyleValue, TextValue } from './svg.ts'

/** How far it is to the next level, along the lower edge. */
export class LevelLine {
  readonly element: HTMLElement
  private readonly level: TextValue
  private readonly share: StyleValue

  constructor() {
    const level = html('b', 'level__number')
    const share = html('i', '')
    this.element = html('div', 'level', level, html('i', 'bar level__way', share))
    this.level = new TextValue(level)
    this.share = new StyleValue(share, 'transform')
  }

  update({ level, levelShare }: HudFrame): void {
    this.level.set(String(level))
    this.share.set(`scaleX(${levelShare.toFixed(3)})`)
  }
}
