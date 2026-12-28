import { FLOCK } from '../content/flock.ts'
import { formatClock, TEXT } from '../content/strings.ts'
import type { HudFrame } from './frame.ts'
import { html, TextValue } from './svg.ts'

const BANNER_SECONDS = 2.8
/** With others waiting, an announcement makes room sooner. */
const BUSY_SECONDS = 1.7
const HOT_FROM = 0.45

/** Words are rare here. One large announcement, one quiet line of advice. */
export class Notices {
  readonly elements: HTMLElement[]
  private readonly banner = html('div', 'banner')
  private readonly title = html('strong', 'banner__title')
  private readonly detail = html('span', 'banner__detail')
  private readonly advice = html('p', 'advice')
  private readonly adviceText: TextValue
  private bannerAge = BANNER_SECONDS
  private silence = 0
  private readonly queue: { title: string; detail: string }[] = []

  constructor() {
    this.banner.append(this.title, this.detail)
    this.banner.setAttribute('role', 'status')
    this.adviceText = new TextValue(this.advice)
    this.elements = [this.banner, this.advice]
  }

  announce(title: string, detail: string): void {
    this.queue.push({ title, detail })
  }

  /** Announcements wait while something more important fills the screen. */
  hold(seconds: number): void {
    this.silence = seconds
    this.bannerAge = BANNER_SECONDS
  }

  private show(title: string, detail: string): void {
    this.title.textContent = title
    this.detail.textContent = detail
    this.bannerAge = 0
    this.banner.classList.remove('is-shown')
    // Reading a size makes the browser notice the removed class, which restarts the animation.
    void this.banner.offsetWidth
    this.banner.classList.add('is-shown')
  }

  update(frame: HudFrame, dt: number): void {
    this.bannerAge += dt
    this.silence = Math.max(0, this.silence - dt)
    const [next] = this.queue
    if (next && this.silence === 0 && this.bannerAge > BUSY_SECONDS) {
      this.queue.shift()
      this.show(next.title, next.detail)
    } else if (this.bannerAge > BANNER_SECONDS) this.banner.classList.remove('is-shown')
    const advice = this.pickAdvice(frame)
    this.advice.classList.toggle('is-shown', advice !== '')
    // The text stays while it fades out.
    if (advice) this.adviceText.set(advice)
  }

  private pickAdvice(frame: HudFrame): string {
    if (!frame.alive) return TEXT.hud.respawn(Math.max(1, Math.ceil(frame.respawnIn)))
    if (frame.travel) return ''
    if (frame.heat > HOT_FROM) return TEXT.hud.heat
    if (frame.exhausted) return TEXT.hud.boostEmpty
    if (frame.shield < 0.02) return TEXT.hud.shieldDown
    if (frame.stowed >= frame.room && frame.deposit) return TEXT.hud.holdFull
    if (frame.wanted > 0) return FLOCK.wantedFor(formatClock(frame.wanted))
    return ''
  }
}
