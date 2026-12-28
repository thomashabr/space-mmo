import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MathUtils, RGBAFormat } from 'three'

const SIZE = 2048

/** Empty lanes swept clean by moons. `at` runs from the inner to the outer edge. */
const GAPS = [
  { at: 0.17, width: 0.006 },
  { at: 0.36, width: 0.021 },
  { at: 0.405, width: 0.004 },
  { at: 0.71, width: 0.007 },
  { at: 0.9, width: 0.013 },
]

/** Smooth random curve over a line. */
function lineNoise(seed: number): (x: number) => number {
  const at = (i: number) => {
    const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453
    return s - Math.floor(s)
  }
  return (x) => {
    const i = Math.floor(x)
    const f = x - i
    return MathUtils.lerp(at(i), at(i + 1), f * f * (3 - 2 * f))
  }
}

/** One line of pixels from the inner to the outer edge of a ring: its color and density. */
export function createRingProfile(colors: { ice: string; dirt: string }, seed: number, anisotropy: number): DataTexture {
  const ice = new Color(colors.ice)
  const dirt = new Color(colors.dirt)
  const data = new Uint8Array(SIZE * 4)
  const noise = lineNoise(seed)
  const color = new Color()
  for (let i = 0; i < SIZE; i++) {
    const r = i / (SIZE - 1)
    const broad = noise(r * 7)
    const grooves = noise(r * 46 + 50)
    const threads = noise(r * 330 + 900)
    let density = 0.2 + broad * 0.55 + (grooves - 0.5) * 0.46 + (threads - 0.5) * 0.34
    density *= MathUtils.smoothstep(r, 0, 0.09) * (1 - MathUtils.smoothstep(r, 0.955, 1))
    for (const gap of GAPS) density *= MathUtils.smoothstep(Math.abs(r - gap.at), gap.width * 0.5, gap.width)
    color.lerpColors(dirt, ice, MathUtils.clamp(0.25 + broad * 0.5 + grooves * 0.45, 0, 1))
    data.set([color.r * 255, color.g * 255, color.b * 255, MathUtils.clamp(density, 0, 1) * 255], i * 4)
  }
  const texture = new DataTexture(data, SIZE, 1, RGBAFormat)
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = anisotropy
  texture.needsUpdate = true
  return texture
}
