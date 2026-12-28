import './ui/ui.css'
import { TEXT } from './content/strings.ts'
import { Game, HOME } from './game.ts'
import { detectQuality } from './render/quality.ts'
import { createShipyard } from './render/ships/shipyard.ts'
import { Stage } from './render/stage.ts'
import { openSaveFile } from './save.ts'

function find<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`Missing ${selector} in index.html.`)
  return element
}

const supportsWebgl2 = (): boolean => document.createElement('canvas').getContext('webgl2') !== null

async function start(): Promise<void> {
  const quality = detectQuality()
  const stage = new Stage(find<HTMLCanvasElement>('.view'), quality, HOME)
  stage.space.finish()
  const shipyard = await createShipyard(stage.renderer, quality, stage.space.mirror)
  const game = new Game(document.body, stage, quality, shipyard, openSaveFile(location.search))
  await stage.warmUp()
  game.start()
  if (import.meta.env.DEV) Object.assign(window, { game, stage })
}

const curtain = find<HTMLElement>('.curtain')
const message = find<HTMLElement>('.curtain strong')
const detail = find<HTMLElement>('.curtain p')
message.textContent = TEXT.hangar.loading

try {
  if (!supportsWebgl2()) throw new Error(TEXT.errors.noWebgl)
  await start()
  curtain.classList.add('is-open')
} catch (error) {
  console.error(error)
  message.textContent = TEXT.errors.title
  detail.textContent = error instanceof Error && error.message === TEXT.errors.noWebgl ? error.message : TEXT.errors.unknown
}
