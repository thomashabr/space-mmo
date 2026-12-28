import { type BufferGeometry, CircleGeometry, MathUtils, TorusGeometry, Vector3 } from 'three'
import { loft, type Rib } from '../ships/kit/loft.ts'
import { around, beam, block, turned } from '../ships/kit/parts.ts'
import { TONE } from '../ships/kit/tones.ts'
import type { Section } from './structure.ts'

// Mechanical parts in the size of houses, shared by giants and landmarks.

/** The open end of an engine facing +Z. */
export function addNozzle(section: Section, { x, y, z }: Vector3, radius: number): void {
  const scaled = (rows: readonly (readonly [number, number])[]) => rows.map(([along, across]) => [along * radius, across * radius] as const)
  const put = (parts: BufferGeometry[]) => parts.map((part) => part.translate(x, y, z))
  section.add('metal', put([turned(scaled([[-1.1, 0.8], [-1, 1.12], [-0.5, 1.2], [-0.42, 1.04], [0.5, 1.16], [0.62, 1.08], [0.1, 0.86], [-0.3, 0.2]]), 28)]), { color: TONE.gunmetal })
  section.add('metal', put(around(block(radius * 0.12, radius * 0.2, radius * 1.1, radius * 0.03).translate(0, radius * 1.13, 0), 12)), { color: TONE.titanium })
  section.add('metal', put(around(block(radius * 0.05, radius * 0.74, radius * 0.2, radius * 0.01).translate(0, radius * 0.44, radius * 0.02), 8)), { color: TONE.graphite })
  section.add('glow', put([new CircleGeometry(radius * 0.84, 28).translate(0, 0, -radius * 0.08)]))
}

/** A lattice girder with a square cross-section along the Z axis. */
export function addTruss(section: Section, from: number, to: number, half: number, bays: number): void {
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => [x * half, y * half] as const)
  const at = (corner: number, bay: number) => new Vector3(...corners[corner % 4], MathUtils.lerp(from, to, bay / bays))
  const long = half * 0.24
  const thin = half * 0.13
  section.add('metal', corners.map((_, i) => beam(at(i, 0), at(i, bays), long, long)), { color: TONE.gunmetal })
  const braces: BufferGeometry[] = []
  for (let bay = 0; bay <= bays; bay++) {
    for (let side = 0; side < 4; side++) {
      braces.push(beam(at(side, bay), at(side + 1, bay), thin, thin))
      if (bay < bays) braces.push(beam(at(side + ((bay + side) % 2), bay), at(side + 1 - ((bay + side) % 2), bay + 1), thin, thin))
    }
  }
  section.add('metal', braces, { color: TONE.steel })
}

/** A curved bone: an arc in the XY plane around `center`, thick at its first end and pointed at the other. */
export function curvedBone(center: Vector3, radius: number, from: number, to: number, thickness: number, width: number): BufferGeometry {
  const steps = 14
  return loft(
    Array.from({ length: steps + 1 }, (_, i): Rib => {
      const share = i / steps
      const angle = MathUtils.degToRad(MathUtils.lerp(from, to, share))
      const slim = 1 - 0.62 * share ** 1.6
      const out = new Vector3(Math.cos(angle), Math.sin(angle), 0)
      return [[1, 0.45], [0.5, 1], [-0.5, 1], [-1, 0.45], [-1, -0.45], [-0.5, -1], [0.5, -1], [1, -0.45]].map(([across, along]) =>
        out.clone().multiplyScalar(radius + across * thickness * 0.5 * slim).add(center).add(new Vector3(0, 0, along * width * 0.5 * slim)),
      )
    }),
  )
}

/** A hoop around the Z axis. */
export const hoop = (radius: number, thickness: number, z: number): BufferGeometry => new TorusGeometry(radius, thickness, 8, 40).translate(0, 0, z)
