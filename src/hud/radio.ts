import { type Speaker, VILMA } from '../content/cast.ts'
import { Hologram } from './hologram.ts'
import { html, TextValue } from './svg.ts'

const READING_SECONDS = { base: 2.4, perLetter: 0.058 }
/** Nobody talks as slowly as others read. */
const TALKING_SECONDS_PER_LETTER = 0.047
const PAUSE_SECONDS = 0.5
/** Small talk needs a channel that has been free for this long. */
const FREE_SECONDS = 3
/** Whoever is interrupted before this share of a message starts over later. */
const UNDERSTOOD = 0.7

/** One of several lines, so that nobody says the same thing every time. */
export const pick = <T>(lines: readonly T[]): T => lines[Math.floor(Math.random() * lines.length)]

/** Friends call in the color of the shield, calls for help and enemies in red. */
export type Tone = 'calm' | 'urgent' | 'hostile'

interface Message {
  words: string
  by: Speaker
  tone: Tone
}

const readingTime = (words: string): number => READING_SECONDS.base + words.length * READING_SECONDS.perLetter

/** Faces with subtitles. Everybody waits until the previous message has been read, except for calls for help. */
export class Radio {
  readonly element: HTMLElement
  private readonly hologram = new Hologram()
  private readonly name = html('b', 'radio__name')
  private readonly texts: { name: TextValue; role: TextValue; words: TextValue }
  private queue: Message[] = []
  private current: Message | null = null
  private left = 0
  private pause = 0
  private silence = 0
  /** Called when a message comes in, for the crackle of the radio. */
  onVoice: (isUrgent: boolean) => void = () => {}

  constructor() {
    const role = html('span', 'radio__role')
    const words = html('span', 'radio__words')
    this.element = html('p', 'radio', this.hologram.element, html('span', 'radio__text', html('span', 'radio__head', this.name, role), words))
    this.element.setAttribute('role', 'status')
    this.texts = { name: new TextValue(this.name), role: new TextValue(role), words: new TextValue(words) }
  }

  /** Speaks as soon as it is their turn. Without a name it is the dispatcher. */
  say(words: string, delay = 0, by = VILMA, tone: Tone = 'calm'): void {
    this.queue.push({ words, by, tone })
    if (this.left === 0) this.pause = Math.max(this.pause, delay)
  }

  /** A call for help cuts in on whoever is talking. */
  interrupt(words: string, by: Speaker, tone: Tone = 'urgent'): void {
    const { current } = this
    if (current?.tone === 'calm' && this.left > readingTime(current.words) * (1 - UNDERSTOOD)) this.queue.unshift(current)
    this.queue.unshift({ words, by, tone })
    this.left = this.pause = 0
  }

  /** Small talk. It is not worth waiting for, so on a busy channel nobody ever hears it. Tells whether somebody did. */
  chat(words: string, by: Speaker, freeFor = FREE_SECONDS): boolean {
    const isFree = this.queue.length === 0 && this.silence >= freeFor
    if (isFree) this.queue.push({ words, by, tone: 'calm' })
    return isFree
  }

  /** Forgets everything unsaid, for example when a new flight begins. */
  clear(): void {
    this.queue = []
    this.current = null
    this.left = this.pause = this.silence = 0
  }

  update(dt: number): void {
    this.silence += dt
    if (this.left > 0) {
      this.silence = 0
      this.left = Math.max(0, this.left - dt)
      if (this.left === 0) this.pause = PAUSE_SECONDS
    } else if (this.pause > 0) this.pause = Math.max(0, this.pause - dt)
    else this.speak(this.queue.shift() ?? null)
    this.element.classList.toggle('is-shown', this.left > 0)
    // The picture keeps moving while it fades out.
    if (this.current && this.silence < 1) this.hologram.update(dt, this.isTalking(this.current))
  }

  private isTalking({ words }: Message): boolean {
    return readingTime(words) - this.left < words.length * TALKING_SECONDS_PER_LETTER
  }

  private speak(message: Message | null): void {
    if (!message) return
    this.current = message
    const { words, by, tone } = message
    this.texts.name.set(by.name)
    this.texts.role.set(by.role)
    this.texts.words.set(words)
    this.left = readingTime(words)
    this.element.dataset.tone = tone
    // The style sheet decides about colors, so the picture asks the name beside it.
    this.hologram.show(by.face, getComputedStyle(this.name).color)
    this.onVoice(tone !== 'calm')
  }
}
