const NAMESPACE = 'http://www.w3.org/2000/svg'

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number> = {},
  ...children: SVGElement[]
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(NAMESPACE, tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value))
  element.append(...children)
  return element
}

export const path = (className: string, d = ''): SVGPathElement => svg('path', { class: className, d })

export function html<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  element.className = className
  element.append(...children)
  return element
}

const point = (radius: number, degrees: number): string => {
  const angle = (degrees * Math.PI) / 180
  return `${(Math.cos(angle) * radius).toFixed(2)} ${(Math.sin(angle) * radius).toFixed(2)}`
}

/** Arc around the origin. Degrees run clockwise from the right, as on screen. */
export function arc(radius: number, from: number, to: number): string {
  const sweep = Math.abs(to - from)
  if (sweep < 0.2) return ''
  // A single arc command cannot draw a full circle.
  if (sweep >= 359.8) return `${arc(radius, from, from + 180)}${arc(radius, from + 180, from + 359.9)}`
  return `M${point(radius, from)}A${radius} ${radius} 0 ${sweep > 180 ? 1 : 0} ${to > from ? 1 : 0} ${point(radius, to)}`
}

/** A closed circle to be filled. Two arcs side by side would show a seam in the middle. */
export const disc = (x: number, y: number, radius: number): string =>
  `M${(x + radius).toFixed(2)} ${y.toFixed(2)}a${radius} ${radius} 0 1 1 ${-2 * radius} 0a${radius} ${radius} 0 1 1 ${2 * radius} 0Z`

/** Short radial strokes at the given angles. */
export const ticks = (inner: number, outer: number, angles: number[]): string =>
  angles.map((angle) => `M${point(inner, angle)}L${point(outer, angle)}`).join('')

/**
 * Writes to the page only when something really changed. Most of the HUD stands
 * still most of the time, and untouched elements cost the browser nothing.
 */
export class Attribute {
  private last: string | null = null
  private readonly element: Element
  private readonly name: string

  constructor(element: Element, name: string) {
    this.element = element
    this.name = name
  }

  set(value: string): void {
    if (value === this.last) return
    this.last = value
    this.element.setAttribute(this.name, value)
  }
}

export class StyleValue {
  private last: string | null = null
  private readonly style: CSSStyleDeclaration
  private readonly name: string

  constructor(element: HTMLElement | SVGElement, name: string) {
    this.style = element.style
    this.name = name
  }

  set(value: string): void {
    if (value === this.last) return
    this.last = value
    this.style.setProperty(this.name, value)
  }
}

export class TextValue {
  private last: string | null = null
  private readonly element: Element

  constructor(element: Element) {
    this.element = element
  }

  set(value: string): void {
    if (value === this.last) return
    this.last = value
    this.element.textContent = value
  }
}
