import { BufferAttribute, type BufferGeometry, Color } from 'three'

/** Colors of bare materials. For metal they say how much light comes back, so even the dark ones are fairly light. */
export const TONE = {
  steel: '#a4a9ab',
  gunmetal: '#6b7377',
  graphite: '#454c50',
  soot: '#24292b',
  titanium: '#b9ad9b',
  copper: '#b5835f',
  hose: '#2d3336',
} as const

/** Light deep inside a ship, weaker than its lamps and cutting edges. */
export const EMBER = new Color().setScalar(0.42)

/** Paints a gradient along the Z axis, for example the rainbow of overheated metal. */
export function tintAlong(geometry: BufferGeometry, stops: readonly (readonly [z: number, tone: string])[]): BufferGeometry {
  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  const tones = stops.map(([z, tone]) => ({ z, color: new Color(tone) }))
  const mixed = new Color()
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i)
    const next = tones.findIndex((stop) => stop.z >= z)
    if (next === -1) mixed.copy(tones[tones.length - 1].color)
    else if (next === 0) mixed.copy(tones[0].color)
    else {
      const from = tones[next - 1]
      const to = tones[next]
      mixed.lerpColors(from.color, to.color, (z - from.z) / (to.z - from.z))
    }
    mixed.toArray(colors, i * 3)
  }
  return geometry.setAttribute('color', new BufferAttribute(colors, 3))
}
