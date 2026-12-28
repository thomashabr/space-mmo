import { formatDistance } from '../content/strings.ts'
import type { FoeMark } from './frame.ts'
import { Attribute, html, path, StyleValue, TextValue } from './svg.ts'

/** Pixels between the frame and the words above it. */
const GAP = 13
/** Pixels the label needs above the frame, and the narrowest it can be. */
const LABEL = { height: 62, width: 190 }

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
]

const corners = (width: number, height: number, length: number): string =>
  CORNERS.map(([x, y]) => `M${x * width} ${y * (height - length)}V${y * height}H${x * (width - length)}`).join('')

export type Target = Pick<FoeMark, 'name' | 'level' | 'y' | 'distance' | 'shield' | 'hull'>

/** Four corners around something worth shooting at, and above them its name and what is left of it. */
export class TargetFrame {
  readonly corners = path('foe__corners')
  readonly label: HTMLElement
  private readonly cornerLength: number
  private readonly noteHeight: number
  private readonly lines = new Attribute(this.corners, 'd')
  private readonly place: StyleValue
  private readonly width: StyleValue
  private readonly distance: TextValue
  private readonly shield: StyleValue
  private readonly hull: StyleValue

  /** `note` is a line above the name. */
  constructor({ name, level }: Pick<Target, 'name' | 'level'>, { cornerLength = 11, note }: { cornerLength?: number; note?: HTMLElement } = {}) {
    this.cornerLength = cornerLength
    this.noteHeight = note ? 26 : 0
    const distance = html('span', 'foe__distance')
    const shield = html('i', '')
    const hull = html('i', '')
    this.label = html(
      'div',
      'foe__label',
      ...(note ? [note] : []),
      html('div', 'foe__title', html('b', 'foe__name', name), html('span', 'foe__level', String(level)), distance),
      html('i', 'bar foe__shield', shield),
      html('i', 'bar foe__hull', hull),
    )
    this.place = new StyleValue(this.label, 'transform')
    this.width = new StyleValue(this.label, 'width')
    this.distance = new TextValue(distance)
    this.shield = new StyleValue(shield, 'transform')
    this.hull = new StyleValue(hull, 'transform')
  }

  /** `width` and `height` are half the size of the frame in pixels. */
  update({ y, distance, shield, hull }: Target, width: number, height: number): void {
    this.lines.set(corners(width, height, this.cornerLength))
    this.distance.set(formatDistance(distance))
    this.shield.set(`scaleX(${shield.toFixed(3)})`)
    this.hull.set(`scaleX(${hull.toFixed(3)})`)
    // Close to the upper edge there is only room below.
    const isBelow = y - height - GAP - LABEL.height - this.noteHeight < 8
    this.width.set(`${Math.max(width * 2, LABEL.width)}px`)
    this.place.set(isBelow ? `translate3d(-50%,${height + GAP}px,0)` : `translate3d(-50%,calc(-100% - ${height + GAP}px),0)`)
  }
}
