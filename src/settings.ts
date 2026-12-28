import type { Maker } from './hud/hud.ts'

export interface Settings {
  sound: boolean
  invertY: boolean
  /** How far the view turns with the hand. 1 is normal. */
  sensitivity: number
  maker: Maker
}

const KEY = 'space-mmo.settings'
/** Slow, normal and fast. */
export const SENSITIVITIES = [0.6, 1, 1.6]
const DEFAULTS: Settings = { sound: true, invertY: false, sensitivity: 1, maker: 'vela' }

/** Reads field by field, so an old or damaged record can never break the game. */
export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof Settings, unknown>>
    return {
      sound: typeof saved.sound === 'boolean' ? saved.sound : DEFAULTS.sound,
      invertY: typeof saved.invertY === 'boolean' ? saved.invertY : DEFAULTS.invertY,
      sensitivity: SENSITIVITIES.find((value) => value === saved.sensitivity) ?? DEFAULTS.sensitivity,
      maker: saved.maker === 'vela' || saved.maker === 'mara' ? saved.maker : DEFAULTS.maker,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // Private browsing can refuse storage. The choice then lasts until the page is closed.
  }
}
