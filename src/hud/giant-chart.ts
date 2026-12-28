import './giant.css'
import { GIANT_NAMES, TEXT } from '../content/strings.ts'
import { GIANTS } from '../sim/giant-specs.ts'
import type { Sphere } from '../sim/types.ts'
import type { GiantInfo, GiantPart } from './frame.ts'
import { arc, Attribute, html, path, svg, TextValue } from './svg.ts'

const TOP = -90

interface PartMark {
  element: SVGGElement
  hull: Attribute
}

/** A plan of the giant from above. It is drawn from the same spheres shots collide with, so it never lies. */
export class GiantChart {
  readonly element = html('div', 'giant')
  private readonly level: TextValue
  private readonly name = html('b', 'giant__name')
  private readonly holder = html('div', 'giant__plan')
  private marks: PartMark[] = []
  private shownId: number | null = null

  constructor() {
    const level = html('span', 'giant__level')
    this.level = new TextValue(level)
    this.element.append(this.holder, html('div', 'giant__words', this.name, level))
  }

  update(giant: GiantInfo | null): void {
    this.element.classList.toggle('is-shown', giant !== null)
    if (!giant) return
    if (giant.id !== this.shownId) this.draw(giant)
    this.element.classList.toggle('is-sealed', giant.sealed)
    this.level.set(TEXT.hud.level(giant.level))
    for (const [i, { element, hull }] of this.marks.entries()) {
      const part = giant.parts[i]
      element.classList.toggle('is-broken', part.hull <= 0)
      element.classList.toggle('is-target', part.targeted)
      if (part.kind !== 'gun') hull.set(arc(SIZE[part.kind], TOP, TOP + 360 * part.hull))
    }
  }

  private draw({ id, kind, parts }: GiantInfo): void {
    this.shownId = id
    this.name.textContent = GIANT_NAMES[kind]
    const { hull, cage } = GIANTS[kind]
    const outline = [...hull, ...cage].map(({ position, radius }) => ({ x: position.x, y: position.z, radius }))
    const left = Math.min(...outline.map(({ x, radius }) => x - radius)) - 14
    const top = Math.min(...outline.map(({ y, radius }) => y - radius)) - 14
    const width = -left * 2
    const height = Math.max(...outline.map(({ y, radius }) => y + radius)) + 14 - top
    this.marks = parts.map(({ kind: part, offset }) => {
      const ring = path('part__hull')
      const element = svg('g', { class: `part part--${part}`, transform: `translate(${offset.x} ${offset.z})` }, ...partShape(part), ring)
      return { element, hull: new Attribute(ring, 'd') }
    })
    this.holder.replaceChildren(
      svg(
        'svg',
        { viewBox: `${left} ${top} ${width} ${height}`, 'aria-hidden': 'true' },
        svg('g', { class: 'giant__hull' }, ...hull.map(disc)),
        svg('g', { class: 'giant__cage' }, ...cage.map(disc)),
        // Guns come first, so that whatever covers the heart, which matters more, lies on top.
        ...this.marks.map(({ element }) => element),
      ),
    )
  }
}

const SIZE: Record<GiantPart, number> = { gun: 7, cover: 19, heart: 26 }

const disc = ({ position, radius }: Sphere): SVGCircleElement => svg('circle', { cx: position.x, cy: position.z, r: radius })

function partShape(kind: GiantPart): SVGElement[] {
  if (kind === 'gun') return [svg('circle', { class: 'part__dot', r: SIZE.gun })]
  const core = svg('circle', { class: 'part__dot', r: SIZE[kind] * 0.42 })
  return [svg('circle', { class: 'part__plate', r: SIZE[kind] }), core]
}
