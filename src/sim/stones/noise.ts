import { random } from '../random.ts'

const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10)

function shuffled(): Uint8Array {
  const dice = { randomState: 1204 }
  const order = Uint8Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const k = Math.floor(random(dice) * (i + 1))
    ;[order[i], order[k]] = [order[k], order[i]]
  }
  return Uint8Array.from({ length: 512 }, (_, i) => order[i & 255])
}
const ORDER = shuffled()

function slope(hash: number, x: number, y: number, z: number): number {
  const h = hash & 15
  const u = h < 8 ? x : y
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z
  return (h & 1 ? -u : u) + (h & 2 ? -v : v)
}

/** Perlin's noise, from -1 to 1. */
export function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [dx, dy, dz] = [x - i, y - j, z - k]
  const [u, v, w] = [fade(dx), fade(dy), fade(dz)]
  const a = ORDER[i & 255] + (j & 255)
  const b = ORDER[(i & 255) + 1] + (j & 255)
  const layer = (up: 0 | 1): number => {
    const [aa, ab, ba, bb] = [ORDER[a & 255], ORDER[(a + 1) & 255], ORDER[b & 255], ORDER[(b + 1) & 255]]
    const h = (k & 255) + up
    return mix(
      mix(slope(ORDER[aa + h], dx, dy, dz - up), slope(ORDER[ba + h], dx - 1, dy, dz - up), u),
      mix(slope(ORDER[ab + h], dx, dy - 1, dz - up), slope(ORDER[bb + h], dx - 1, dy - 1, dz - up), u),
      v,
    )
  }
  return mix(layer(0), layer(1), w)
}
