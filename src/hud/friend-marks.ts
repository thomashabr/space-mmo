import './flock.css'
import type { FriendMark, GuideMark, HudFrame, ScreenPoint } from './frame.ts'
import { isCrowded, LABEL_ROOM } from './guide-marker.ts'
import { html, path, StyleValue, svg, TextValue } from './svg.ts'

/** The sign of the Flock is a bird the way children draw it. It stands in space, on the board with the prices and on the map. */
const WINGS = 'M-11 -1C-8 -7 -3 -6 0 2C3 -6 8 -7 11 -1'

export const flockSign = (className: string): SVGSVGElement =>
  svg('svg', { viewBox: '-14 -14 28 28', class: `flock-sign ${className}`, 'aria-hidden': 'true' }, path('flock-sign__plate', WINGS), path('flock-sign__wings', WINGS))

const ARROW = 'M-5 -4L0 2L5 -4'

/** Our own warships carry the same arrow as those of the enemy, only in the color of friends. */
const warshipSign = (): SVGSVGElement =>
  svg('svg', { class: 'friend__sign friend__arrow', viewBox: '-8 -8 16 16', 'aria-hidden': 'true' }, path('foe__arrow-plate', ARROW), path('friend__arrow-line', ARROW))

/** Pixels between a ship and its sign. */
const GAP = 13
/** Whoever is this close to the gunsight is being looked at, in pixels. */
const LOOKED_AT = 80
/** Two marks on the rim of the ring keep this many degrees apart. */
const APART = 17
/** Pixels up and down in which the name of a target would run into the name of a friend. */
const LINES = 56
/** Two names closer than this cannot be read, in pixels. */
const NAME = { width: 130, height: 40 }

/** One ship of the Flock: a quiet sign and, for those who come closer or need help, a name. */
class FriendTag {
  readonly element: HTMLElement
  private readonly place: StyleValue
  private readonly uprightness: StyleValue
  private readonly health: StyleValue
  private readonly detail: TextValue
  private isLeft = false

  constructor({ name, isWarship }: FriendMark) {
    const detail = html('span', 'friend__detail')
    const health = html('i', 'friend__health', html('i', ''))
    this.element = html('div', 'friend', isWarship ? warshipSign() : flockSign('friend__sign'), html('div', 'friend__arm', html('div', 'friend__label', html('b', 'friend__name', name), detail, health)))
    this.place = new StyleValue(this.element, 'transform')
    this.uprightness = new StyleValue(this.element, '--back')
    this.health = new StyleValue(health, '--left')
    this.detail = new TextValue(detail)
  }

  /** `named` lists the places of all names written so far. */
  update(friend: FriendMark, frame: HudFrame, named: ScreenPoint[]): void {
    const { ship, reticle, seat, guide, foes } = frame
    const { onScreen, inDistress, x, y, extent } = friend
    const { classList } = this.element
    classList.toggle('is-hidden', !onScreen && !inDistress)
    if (!onScreen && !inDistress) return
    const top = y - extent.y - GAP
    classList.toggle('is-off', !onScreen)
    classList.toggle('is-alarmed', inDistress)
    const isCovered = onScreen && named.some((other) => Math.abs(other.x - x) < NAME.width && Math.abs(other.y - top) < NAME.height)
    const isLookedAt = Math.hypot(x - reticle.x, y - reticle.y) < LOOKED_AT
    const isNamed = !isCovered && (friend.isWarship ? isLookedAt && friend.isNear : friend.isNear || inDistress || isLookedAt)
    if (isNamed && onScreen) named.push({ x, y: top })
    classList.toggle('is-named', isNamed)
    // Whoever attacks a friend is close to it and has a name too. A few pixels in the middle keep the words from flickering.
    const target = foes.find((foe) => foe.targeted && foe.onScreen && Math.abs(foe.y - top) < LINES && Math.abs(foe.x - x) < LABEL_ROOM)
    if (target && Math.abs(target.x - x) > 14) this.isLeft = target.x > x
    if (x < LABEL_ROOM) this.isLeft = false
    if (isCrowded(x, frame)) this.isLeft = true
    classList.toggle('is-left', onScreen ? this.isLeft : Math.abs(friend.angle) > 90)
    this.detail.set(friend.detail)
    this.health.set(friend.health.toFixed(2))
    if (onScreen) {
      this.place.set(`translate3d(${x.toFixed(1)}px,${top.toFixed(1)}px,0)`)
      this.uprightness.set('0deg')
      return
    }
    // Calls for help from behind reach the pilot at the rim of the ring, like the way to the quest.
    const angle = stepAside(friend.angle, guide)
    const centerX = ship.x + (reticle.x - ship.x) * seat
    const centerY = ship.y + (reticle.y - ship.y) * seat
    this.place.set(`translate3d(${centerX.toFixed(1)}px,${centerY.toFixed(1)}px,0) rotate(${angle.toFixed(1)}deg) translateX(calc(var(--r) * 1.42))`)
    this.uprightness.set(`${(-angle).toFixed(1)}deg`)
  }
}

/** Makes room for the mark of the quest when both lie in the same direction. */
function stepAside(angle: number, guide: GuideMark | null): number {
  if (!guide || guide.onScreen) return angle
  const between = ((angle - guide.angle + 540) % 360) - 180
  return Math.abs(between) < APART ? guide.angle + (between < 0 ? -APART : APART) : angle
}

export class FriendMarks {
  readonly element = html('div', 'friends')
  private readonly tags = new Map<number, FriendTag>()

  update(frame: HudFrame): void {
    const named: ScreenPoint[] = []
    // Whoever calls for help gets to say their name first.
    for (const friend of frame.friends.toSorted((a, b) => Number(b.inDistress) - Number(a.inDistress))) {
      let tag = this.tags.get(friend.id)
      if (!tag) {
        tag = new FriendTag(friend)
        this.tags.set(friend.id, tag)
        this.element.append(tag.element)
      }
      tag.update(friend, frame, named)
    }
    for (const [id, tag] of this.tags) {
      if (frame.friends.some((friend) => friend.id === id)) continue
      tag.element.remove()
      this.tags.delete(id)
    }
  }
}
