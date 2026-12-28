import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three'

const SIZE = 128

/** Soft clouds that repeat without a seam. Flames cover large parts of the screen, and reading a picture is much cheaper than computing noise. */
export function createFireNoise(): DataTexture {
  const pixels = new Uint8Array(SIZE * SIZE)
  const octaves = [4, 8, 16, 32].map(createLattice)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let sum = 0
      for (const [i, octave] of octaves.entries()) sum += octave(x / SIZE, y / SIZE) * 0.5 ** (i + 1)
      pixels[y * SIZE + x] = Math.round((sum / (1 - 0.5 ** octaves.length)) * 255)
    }
  }
  const texture = new DataTexture(pixels, SIZE, SIZE, RedFormat)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const ease = (t: number): number => t * t * (3 - 2 * t)

/** Smooth hills between random heights on a grid whose edges meet. */
function createLattice(cells: number): (x: number, y: number) => number {
  const heights = Array.from({ length: cells * cells }, () => Math.random())
  const at = (x: number, y: number) => heights[(y % cells) * cells + (x % cells)]
  return (x, y) => {
    const [column, row] = [Math.floor(x * cells), Math.floor(y * cells)]
    const [u, v] = [ease(x * cells - column), ease(y * cells - row)]
    const top = at(column, row) * (1 - u) + at(column + 1, row) * u
    const bottom = at(column, row + 1) * (1 - u) + at(column + 1, row + 1) * u
    return top * (1 - v) + bottom * v
  }
}
