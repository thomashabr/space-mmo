import type { Face } from '../content/cast.ts'
import { html } from './svg.ts'

/** Pixels of one frame. */
const SIZE = 320
/** What the four frames of a picture show. */
const SILENT = 0
const BLINK = 3
const SPEECH = [1, 2, 0, 2, 1, 2, 1, 0, 1, 2]
const FRAME_SECONDS = 1 / 24
/** Seconds between two movements of a mouth, and how long a blink takes. */
const SYLLABLE = 0.105
const BLINK_SECONDS = 0.13
/** Seconds in which the picture finds its shape, and how often it slips for a moment. */
const TUNING = 0.32
const SLIP = { every: 2.7, seconds: 0.09 }
const BANDS = 14

type Rgb = readonly [number, number, number]

/** Dark parts of the picture stay transparent, light ones shine in the color of the caller and the brightest in white. */
function tinted(picture: CanvasImageSource, tint: Rgb): HTMLCanvasElement {
  const sheet = html('canvas', '')
  sheet.width = SIZE * 4
  sheet.height = SIZE
  const pen = sheet.getContext('2d', { willReadFrequently: true })
  if (!pen) return sheet
  pen.drawImage(picture, 0, 0, sheet.width, SIZE)
  const image = pen.getImageData(0, 0, sheet.width, SIZE)
  const { data } = image
  const ramp = Array.from({ length: 256 }, (_, gray) => {
    const light = gray / 255
    const [r, g, b] = tint.map((channel) => Math.min(1, channel * light * 1.12 + light ** 3.4 * 0.62))
    const alpha = Math.max(r, g, b, 0.001)
    return [r, g, b, alpha].map((channel, i) => Math.round((i < 3 ? channel / alpha : channel) * 255))
  })
  for (let i = 0; i < data.length; i += 4) data.set(ramp[data[i]], i)
  pen.putImageData(image, 0, 0)
  return sheet
}

/** The face of whoever is talking. It moves its mouth, blinks and suffers from a bad connection. */
export class Hologram {
  readonly element = html('canvas', 'hologram')
  private readonly pen: CanvasRenderingContext2D | null
  private readonly pictures = new Map<Face, HTMLImageElement>()
  private readonly sheets = new Map<string, HTMLCanvasElement>()
  private sheet: HTMLCanvasElement | null = null
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  private age = 0
  private sinceFrame = 0

  constructor() {
    this.element.width = this.element.height = SIZE
    this.element.setAttribute('aria-hidden', 'true')
    this.pen = this.element.getContext('2d')
  }

  /** `tint` is a color the way the browser reports it, for example "rgb(143, 208, 255)". */
  show(face: Face, tint: string): void {
    this.age = 0
    this.sinceFrame = FRAME_SECONDS
    this.sheet = null
    const key = `${face} ${tint}`
    const known = this.sheets.get(key)
    if (known) {
      this.sheet = known
      return
    }
    const picture = this.fetch(face)
    // Without a picture the words have to do.
    picture.decode().then(
      () => {
        const [r, g, b] = (tint.match(/[\d.]+/g) ?? ['143', '208', '255']).map((channel) => Number(channel) / 255)
        const sheet = tinted(picture, [r, g, b])
        this.sheets.set(key, sheet)
        this.sheet = sheet
      },
      () => {},
    )
  }

  private fetch(face: Face): HTMLImageElement {
    const known = this.pictures.get(face)
    if (known) return known
    const picture = new Image()
    picture.src = `${import.meta.env.BASE_URL}faces/${face}.webp`
    this.pictures.set(face, picture)
    return picture
  }

  update(dt: number, isTalking: boolean): void {
    this.age += dt
    this.sinceFrame += dt
    if (this.sinceFrame < FRAME_SECONDS || !this.pen) return
    this.sinceFrame = 0
    this.pen.clearRect(0, 0, SIZE, SIZE)
    if (this.sheet) this.draw(this.pen, this.sheet, this.pickFrame(isTalking))
  }

  private pickFrame(isTalking: boolean): number {
    if (this.calm) return SILENT
    if (this.age % 3.4 < BLINK_SECONDS) return BLINK
    return isTalking ? SPEECH[Math.floor(this.age / SYLLABLE) % SPEECH.length] : SILENT
  }

  private draw(pen: CanvasRenderingContext2D, sheet: HTMLCanvasElement, frame: number): void {
    const { age, calm } = this
    const tuning = calm ? 1 : Math.min(1, age / TUNING)
    const isSlipping = !calm && (tuning < 1 || age % SLIP.every > SLIP.every - SLIP.seconds)
    pen.globalAlpha = calm ? 1 : (0.9 + 0.1 * Math.sin(age * 47)) * tuning
    if (!isSlipping) {
      pen.drawImage(sheet, frame * SIZE, 0, SIZE, SIZE, 0, 0, SIZE, SIZE)
      return
    }
    // A bad signal arrives in bands that miss each other.
    const height = SIZE / BANDS
    for (let i = 0; i < BANDS; i++) {
      const slip = Math.sin(i * 12.9 + Math.floor(age * 30) * 7.1) ** 3 * (6 + (1 - tuning) * 90)
      pen.drawImage(sheet, frame * SIZE, i * height, SIZE, height, slip, i * height, SIZE, height)
    }
  }
}
