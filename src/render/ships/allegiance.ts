import { type BufferAttribute, BufferGeometry, Color, type InterleavedBufferAttribute } from 'three'
import { LIGHT } from '../palette.ts'

// Both sides of the war build ships, and which of them is the enemy depends on who is
// looking. Lamps, engines and furnaces show it: cool light is ours, hot light wants to
// kill us. Windows stay warm and position lights stay red and green on everybody.

/** Deep and pale end of the light of friends and enemies. */
const TINTS = {
  friend: [new Color('#3c9dff'), new Color('#d2e9ff')],
  foe: [new Color('#ff3812'), new Color('#ffc09a')],
} as const

type Colors = BufferAttribute | InterleavedBufferAttribute

const isCool = ({ r, g, b }: Color): boolean => b > g && b > r * 1.05
/** Orange without any white in it. Warm windows and red lamps have far more blue. */
const isFire = ({ r, b }: Color): boolean => b < r * 0.03

/** The colors of the same lamps on a friend or on an enemy. */
export function tinted(lamps: Colors, isFoe: boolean): Colors {
  const colors = lamps.clone()
  const [deep, pale] = TINTS[isFoe ? 'foe' : 'friend']
  const color = new Color()
  for (let i = 0; i < colors.count; i++) {
    color.fromBufferAttribute(colors, i)
    if (!isCool(color) && !isFire(color)) continue
    const paleness = Math.min(color.r, color.g, color.b) / Math.max(color.r, color.g, color.b)
    color.lerpColors(deep, pale, Math.min(1, paleness * 1.4))
    colors.setXYZ(i, color.r, color.g, color.b)
  }
  return colors
}

/** The same shape in other colors. Everything else is shared with the original. */
export function recolored(shape: BufferGeometry, colors: Colors): BufferGeometry {
  const twin = new BufferGeometry()
  for (const [name, attribute] of Object.entries(shape.attributes)) twin.setAttribute(name, attribute)
  return twin.setIndex(shape.index).setAttribute('color', colors)
}

export const lightOf = (isFoe: boolean): Color => (isFoe ? LIGHT.foe : LIGHT.friend)
export const trailLightOf = (isFoe: boolean): Color => (isFoe ? LIGHT.foeTrail : LIGHT.friend)
