import './raid.css'
import { PERIL_TEXTS, TEXT } from '../content/strings.ts'
import { EYES, eyeSpots, HEART, PLUMES, type Wing, wingAt } from '../sim/firebird.ts'
import { addScaled, clamp, cross, normalize, type Vec3, vec3 } from '../sim/math.ts'
import { type HudFrame, RAID_PHASES, type RaidInfo } from './frame.ts'
import { arc, Attribute, html, path, StyleValue, svg, TextValue } from './svg.ts'

const TOP = -90
const OPEN = { spread: 1, beat: 0 }
/** Every eye keeps three feathers alight. */
const FEATHERS_PER_EYE = (PLUMES * 2) / EYES
const FURNACE_RADIUS = 46
const BODY = 'M0 -190C15 -180 20 -160 12 -140C10 -118 27 -100 41 -58C53 -18 45 52 22 104C13 146 8 214 0 268C-8 214 -13 146 -22 104C-45 52 -53 -18 -41 -58C-27 -100 -10 -118 -12 -140C-20 -160 -15 -180 0 -190Z'

/** Somebody who faces him sees his right wing on the left. */
const seen = ({ x, y }: Vec3, side: 1 | -1): string => `${(-x * side).toFixed(1)} ${(-y).toFixed(1)}`

function drawFeather({ root, direction, length }: Wing['plumes'][number], side: 1 | -1): string {
  const across = normalize(cross(direction, vec3(0, 0, 1)))
  const at = (along: number, aside: number) => seen(addScaled(addScaled(root, direction, length * along), across, aside), side)
  return `M${at(0.03, 0)}C${at(0.3, 20)} ${at(0.72, 25)} ${at(1, 0)}C${at(0.72, -25)} ${at(0.3, -20)} ${at(0.03, 0)}Z`
}

/** One feather that burns with a certain strength. */
class Feather {
  readonly element: SVGPathElement
  private readonly glow: StyleValue

  constructor(shape: string) {
    this.element = path('raid__feather', shape)
    this.glow = new StyleValue(this.element, '--glow')
  }

  burn(share: number): void {
    this.element.classList.toggle('is-burning', share > 0)
    this.glow.set(clamp(share, 0, 1).toFixed(2))
  }
}

/**
 * The Firebird as his own emblem. The feathers are the health he has left: first
 * each eye keeps three of them alight, and after his rebirth they go out from the
 * tips to the heart. Below stands what to do about whatever he is up to.
 */
export class RaidChart {
  readonly element = html('div', 'raid')
  /** From the shoulder to the wrist, right wing first. */
  private readonly feathers: Feather[]
  private readonly eyes: SVGCircleElement[]
  private readonly furnace = path('raid__hull')
  private readonly furnaceHull = new Attribute(this.furnace, 'd')
  private readonly level: TextValue
  private readonly phases = RAID_PHASES.map(() => html('i', 'raid__phase'))
  private readonly phase: Attribute
  private readonly call = html('div', 'raid__call')
  private readonly words: TextValue
  private readonly time: StyleValue

  constructor() {
    const wing = wingAt(OPEN)
    const sides = [1, -1] as const
    this.feathers = sides.flatMap((side) => wing.plumes.map((plume) => new Feather(drawFeather(plume, side))))
    this.eyes = eyeSpots(OPEN).map((spot) => svg('circle', { class: 'raid__eye', cx: -spot.x, cy: -spot.y, r: 18 }))
    const arms = sides.map((side) => path('raid__arm', `M${wing.arm.map((joint) => seen(joint, side)).join('L')}`))
    const heart = svg(
      'g',
      { class: 'raid__furnace', transform: `translate(0 ${-HEART.y})` },
      svg('circle', { class: 'raid__plate', r: FURNACE_RADIUS }),
      svg('circle', { class: 'raid__core', r: FURNACE_RADIUS * 0.42 }),
      this.furnace,
    )
    const bird = svg(
      'svg',
      { viewBox: '-500 -420 1000 700', 'aria-hidden': 'true' },
      ...this.feathers.map(({ element }) => element),
      ...arms,
      path('raid__body', BODY),
      ...this.eyes,
      heart,
    )
    const level = html('span', 'raid__level')
    const phases = html('span', 'raid__phases', ...this.phases)
    phases.setAttribute('role', 'img')
    const words = html('strong', 'raid__words')
    const time = html('i', 'raid__left')
    this.call.append(words, html('i', 'raid__time', time))
    this.call.setAttribute('role', 'status')
    this.element.append(html('div', 'raid__bird', bird), html('div', 'raid__title', html('b', 'raid__name', TEXT.raid.boss), level, phases), this.call)
    this.level = new TextValue(level)
    this.phase = new Attribute(phases, 'aria-label')
    this.words = new TextValue(words)
    this.time = new StyleValue(time, 'transform')
  }

  update({ raid, alive }: HudFrame): void {
    this.element.classList.toggle('is-shown', raid !== null)
    if (!raid) return
    this.level.set(TEXT.hud.level(raid.level))
    this.phase.set(TEXT.raid.phase(Math.min(raid.phase + 1, RAID_PHASES.length), RAID_PHASES.length))
    for (const [i, mark] of this.phases.entries()) {
      mark.classList.toggle('is-over', i < raid.phase)
      mark.classList.toggle('is-on', i === raid.phase)
    }
    this.kindle(raid)
    this.warn(alive ? raid.warning : null)
  }

  private kindle({ phase, eyes, furnace, reborn }: RaidInfo): void {
    for (const [i, feather] of this.feathers.entries()) {
      const inWing = i % PLUMES
      if (phase >= RAID_PHASES.indexOf('reborn')) feather.burn(reborn * PLUMES - inWing)
      else {
        // The feather that carries the eye is the last one of its three to go out.
        const eye = eyes.at(Math.floor(i / FEATHERS_PER_EYE))
        feather.burn((eye?.hull ?? 0) * FEATHERS_PER_EYE - (FEATHERS_PER_EYE - 1 - (inWing % FEATHERS_PER_EYE)))
      }
    }
    for (const [i, element] of this.eyes.entries()) {
      const eye = eyes.at(i)
      element.classList.toggle('is-burning', phase === 0 && (eye?.hull ?? 0) > 0)
      element.classList.toggle('is-target', eye?.targeted ?? false)
    }
    this.element.classList.toggle('is-open', furnace !== null)
    this.furnaceHull.set(furnace === null ? '' : arc(FURNACE_RADIUS, TOP, TOP + 360 * furnace))
  }

  private warn(warning: RaidInfo['warning']): void {
    this.call.classList.toggle('is-shown', warning !== null)
    // The words stay while they fade out.
    if (!warning) return
    const { peril, left } = warning
    this.call.dataset.peril = peril
    this.words.set(PERIL_TEXTS[peril])
    this.call.classList.toggle('is-counting', left !== null)
    if (left !== null) this.time.set(`scaleX(${left.toFixed(3)})`)
  }
}
