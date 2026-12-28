import { type BufferGeometry, MathUtils, RingGeometry, Vector3 } from 'three'
import type { HullBox } from '../hulls/fittings.ts'
import { loft, type Rib } from '../kit/loft.ts'
import { around, turned } from '../kit/parts.ts'
import { curve, Skin } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'

// Machinery that several engines have in common, built around the Z axis.

/** Surface of a round body with slightly squared shoulders. `rows` are its radii along the axis, `box` is how square it is. */
export function cowlSkin(rows: readonly (readonly [z: number, radius: number])[], box: number): Skin {
  const radiusAt = curve(rows)
  return new Skin(
    (z, degrees) => {
      const angle = MathUtils.degToRad(degrees)
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
      // Smooth instead of a sharp corner on the diagonals, otherwise highlights would break there.
      const corner = 1 / (Math.abs(cos) ** 6 + Math.abs(sin) ** 6) ** (1 / 6)
      const radius = radiusAt(z)[0] * (1 + box * (corner - 1))
      return new Vector3(cos * radius, sin * radius, z)
    },
    [0.01, 0.6],
    -1,
  )
}

/** A twisted blade standing on the hub. `lean` says how far it is turned into the wind at the root and at the tip. */
function createBlade(root: number, tip: number, chord: number, lean: readonly [number, number] = [0.5, 1.05]): BufferGeometry {
  const ribs: Rib[] = [0, 0.5, 1].map((t) => {
    const radius = MathUtils.lerp(root, tip, t)
    const twist = MathUtils.lerp(lean[0], lean[1], t)
    const along = new Vector3(Math.sin(twist), 0, Math.cos(twist)).multiplyScalar(chord / 2)
    const across = new Vector3(Math.cos(twist), 0, -Math.sin(twist)).multiplyScalar(0.012)
    const middle = new Vector3(0, radius, 0)
    return [
      middle.clone().add(along),
      middle.clone().add(across),
      middle.clone().sub(along),
      middle.clone().sub(across),
    ]
  })
  return loft(ribs)
}

/** The burner inside a nozzle: a cone, a wheel of vanes and the fire behind them. `z` is where the fire burns. */
export function addBurner(engine: HullBox, z: number, radius: number): void {
  const cone = turned([[z, 0.2], [z + 0.2, 0.17], [z + 0.5, 0.02]], 16)
  const vanes = around(createBlade(0.18, radius - 0.02, 0.16), 16).map((blade) => blade.translate(0, 0, z + 0.12))
  engine.add('metal', [cone, ...vanes], { color: TONE.titanium })
  engine.add('glow', new RingGeometry(0.2, radius - 0.015, 40).translate(0, 0, z + 0.01))
}
