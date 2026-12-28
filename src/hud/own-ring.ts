import { TEXT } from '../content/strings.ts'
import type { HudFrame } from './frame.ts'
import { arc, Attribute, html, path, StyleValue, svg, TextValue, ticks } from './svg.ts'

// The ring is drawn at a radius of 100 units and scaled to the screen.
// Angles run clockwise from the right, so 90 is down.

interface Range {
  from: number
  to: number
}

const SHIELD: Range = { from: 142, to: 218 }
const ENERGY: Range = { from: 38, to: -38 }
const HEAT: Range = { from: -124, to: -56 }
/** The hull hangs below the ship in short plates. The first one lies on the left. */
const PLATES = { count: 12, from: 117.85, step: -4.75, length: 3.6 }
const THREAT_LIMIT = 6
const WOUND_LIMIT = 4
const WOUND_SECONDS = 0.9

const along = ({ from, to }: Range, fraction: number): number => from + (to - from) * fraction
const outline = (ranges: Range[]) => ranges.map(({ from, to }) => arc(100, from, to)).join('')

function plates(from: number, to: number): string {
  const { step, length } = PLATES
  return Array.from({ length: to - from }, (_, i) => PLATES.from + (from + i) * step).map((angle) => arc(100, angle, angle - length)).join('')
}

interface Wound {
  path: SVGPathElement
  opacity: Attribute
  age: number
}

/** The pilot's own state, worn around the ship instead of parked in a corner. */
export class OwnRing {
  readonly element: HTMLElement
  private readonly place: StyleValue
  private readonly shield: Attribute
  private readonly shieldPoints: TextValue
  private readonly energy: Attribute
  private readonly hull: Attribute
  private readonly lost: Attribute
  private readonly heat: Attribute
  private readonly speed: TextValue
  private readonly stretch: StyleValue
  private readonly threats: { d: Attribute; opacity: Attribute }[]
  private readonly wounds: Wound[]
  private nextWound = 0

  constructor() {
    const shield = path('ring__fill ring__fill--shield')
    const energy = path('ring__fill ring__fill--energy')
    const hull = path('ring__plates')
    const lost = path('ring__plates ring__plates--lost')
    const heat = path('ring__fill ring__fill--heat')
    const threats = Array.from({ length: THREAT_LIMIT }, () => path('ring__threat'))
    const wounds = Array.from({ length: WOUND_LIMIT }, () => path('ring__wound'))
    const ends = [SHIELD.from, SHIELD.to, ENERGY.from, ENERGY.to]

    const drawing = svg(
      'svg',
      { viewBox: '-150 -150 300 300', class: 'ring__drawing', 'aria-hidden': 'true' },
      path('ring__plate', outline([SHIELD, ENERGY])),
      path('ring__track', outline([ENERGY])),
      path('ring__track ring__track--heat', outline([HEAT])),
      path('ring__track ring__track--shield', outline([SHIELD])),
      path('ring__ends', ticks(95.5, 105.5, ends)),
      ...wounds,
      ...threats,
      lost,
      hull,
      shield,
      energy,
      heat,
    )
    const points = html('b', 'ring__points')
    const speed = html('b', 'ring__digits')
    this.element = html('div', 'ring', html('div', 'ring__body', drawing, points, html('div', 'ring__speed', speed, html('span', 'ring__unit', TEXT.hud.speedUnit))))

    this.place = new StyleValue(this.element, 'transform')
    this.shield = new Attribute(shield, 'd')
    this.shieldPoints = new TextValue(points)
    this.energy = new Attribute(energy, 'd')
    this.hull = new Attribute(hull, 'd')
    this.lost = new Attribute(lost, 'd')
    this.heat = new Attribute(heat, 'd')
    this.speed = new TextValue(speed)
    this.stretch = new StyleValue(speed, 'font-stretch')
    this.threats = threats.map((threat) => ({ d: new Attribute(threat, 'd'), opacity: new Attribute(threat, 'opacity') }))
    this.wounds = wounds.map((wound) => ({ path: wound, opacity: new Attribute(wound, 'opacity'), age: WOUND_SECONDS }))
  }

  /** Lights up the side the shot came from. */
  showWound(angle: number): void {
    const wound = this.wounds[this.nextWound]
    this.nextWound = (this.nextWound + 1) % WOUND_LIMIT
    wound.path.setAttribute('d', arc(116, angle - 24, angle + 24))
    wound.age = 0
  }

  update(frame: HudFrame, dt: number): void {
    // From outside the ring hugs the ship, on the bridge it hangs around the gunsight.
    const x = frame.ship.x + (frame.reticle.x - frame.ship.x) * frame.seat
    const y = frame.ship.y + (frame.reticle.y - frame.ship.y) * frame.seat
    this.place.set(`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`)

    this.shield.set(arc(100, SHIELD.from, along(SHIELD, frame.shield)))
    this.shieldPoints.set(String(frame.shieldPoints))
    this.energy.set(arc(100, ENERGY.from, along(ENERGY, frame.energy)))
    this.heat.set(arc(100, HEAT.from, along(HEAT, frame.heat)))
    const left = frame.alive ? Math.max(1, Math.ceil(frame.hull * PLATES.count)) : 0
    this.hull.set(plates(0, left))
    this.lost.set(plates(left, PLATES.count))

    const { classList } = this.element
    classList.toggle('is-critical', frame.hull < 0.35)
    classList.toggle('is-bare', frame.shield < 0.02)
    classList.toggle('is-exhausted', frame.exhausted)
    classList.toggle('is-hot', frame.heat > 0.01)

    this.speed.set(String(Math.round(frame.speed)))
    // The faster the ship, the wider the digits.
    this.stretch.set(`${Math.round(84 + Math.min(1, frame.pace / 1.9) * 41)}%`)
    this.drawThreats(frame)
    this.fadeWounds(dt)
  }

  private drawThreats({ foes }: HudFrame): void {
    const hidden = foes.filter((foe) => !foe.onScreen && !foe.mounted)
    this.threats.forEach((threat, i) => {
      const foe = hidden[i]
      if (!foe) {
        threat.opacity.set('0')
        return
      }
      const closeness = Math.max(0, 1 - foe.distance / 1600)
      const half = 4 + closeness * 11
      threat.d.set(arc(124, foe.angle - half, foe.angle + half))
      threat.opacity.set((0.55 + closeness * 0.45).toFixed(2))
    })
  }

  private fadeWounds(dt: number): void {
    for (const wound of this.wounds) {
      wound.age = Math.min(WOUND_SECONDS, wound.age + dt)
      wound.opacity.set(((1 - wound.age / WOUND_SECONDS) ** 1.5).toFixed(2))
    }
  }
}
