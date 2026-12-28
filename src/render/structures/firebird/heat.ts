import { BufferAttribute, type BufferGeometry, Color, MathUtils, Vector3 } from 'three'

// Colors of the fire inside the Firebird, from dying embers to almost white.

const STOPS = [
  { heat: 0, color: new Color('#2a0400') },
  { heat: 0.35, color: new Color('#b81a06') },
  { heat: 0.65, color: new Color('#ff5a1c') },
  { heat: 0.88, color: new Color('#ff9a4a') },
  { heat: 1, color: new Color('#ffdcae') },
]

export function fireAt(heat: number, target = new Color()): Color {
  const next = STOPS.findIndex((stop) => stop.heat >= heat)
  if (next === 0) return target.copy(STOPS[0].color)
  if (next < 0) return target.copy(STOPS[STOPS.length - 1].color)
  const [from, to] = [STOPS[next - 1], STOPS[next]]
  return target.lerpColors(from.color, to.color, MathUtils.inverseLerp(from.heat, to.heat, heat))
}

/** Paints a shape by how hot each of its points is. */
export function heatAlong(geometry: BufferGeometry, heatAt: (point: Vector3) => number): BufferGeometry {
  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  const point = new Vector3()
  const color = new Color()
  for (let i = 0; i < position.count; i++) fireAt(MathUtils.clamp(heatAt(point.fromBufferAttribute(position, i)), 0, 1), color).toArray(colors, i * 3)
  return geometry.setAttribute('color', new BufferAttribute(colors, 3))
}
