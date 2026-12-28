import { Color, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three'

// A coat is four squares: the main color, the second one, the accent and the dark parts.
// Each of them repeats all over the hull, and every plate knows which one it wears.

export type Coat = DataArrayTexture
export type CoatColors = readonly [main: string, second: string, accent: string, dark: string]

/** A drawing with the four squares: main and second on top, accent and dark below. */
export type Artwork = HTMLImageElement

const SQUARES = [[0, 0], [1, 0], [0, 1], [1, 1]] as const

export async function loadArtwork(url: string): Promise<Artwork | null> {
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } catch (error) {
    // The ship can fly in plain colors, so a broken artwork file must not stop the game.
    console.warn(`Coat ${url} could not be loaded.`, error)
    return null
  }
}

/** `size` is the width of one square in pixels. */
export function createCoat(artwork: Artwork, size: number): Coat {
  // Drawn on a canvas first, because Safari may refuse to use an SVG file as a texture directly.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size * 2
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('No 2D canvas available.')
  context.drawImage(artwork, 0, 0, size * 2, size * 2)
  const data = new Uint8Array(size * size * 4 * SQUARES.length)
  SQUARES.forEach(([x, y], layer) => data.set(context.getImageData(x * size, y * size, size, size).data, layer * size * size * 4))
  return layered(data, size)
}

/** Plain colors for everything that has no artwork. */
export function solidCoat(colors: CoatColors): Coat {
  const data = new Uint8Array(colors.flatMap((tone) => {
    const { r, g, b } = new Color(tone).convertLinearToSRGB()
    return [r * 255, g * 255, b * 255, 255].map(Math.round)
  }))
  return layered(data, 1)
}

function layered(data: Uint8Array<ArrayBuffer>, size: number): Coat {
  const coat = new DataArrayTexture(data, size, size, SQUARES.length)
  coat.colorSpace = SRGBColorSpace
  coat.wrapS = coat.wrapT = RepeatWrapping
  coat.minFilter = LinearMipmapLinearFilter
  coat.magFilter = LinearFilter
  coat.anisotropy = 8
  coat.generateMipmaps = true
  coat.needsUpdate = true
  return coat
}
