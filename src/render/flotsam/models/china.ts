import { type BufferGeometry, MathUtils, type MeshStandardMaterial, type Texture, Vector3 } from 'three'
import { NOISE } from '../../glsl.ts'
import type { HullBox } from '../../ships/hulls/fittings.ts'
import { loft, type Rib } from '../../ships/kit/loft.ts'
import { SWATCH } from '../../ships/kit/plating.ts'
import { curve } from '../../ships/kit/skin.ts'
import { createBuilding } from '../../structures/building.ts'
import { type Corner, fitted, net, sewn, stitch } from '../sheets.ts'
import { createSurface } from '../surface.ts'
import { BAND, FACE, PLAIN, STROKE } from './china-pattern.ts'

// Everything that was on the shelf when the bull came in.

/** From the first to the last point of an outline: distance from the axis, height, and where its paint comes from. */
type Outline = readonly (readonly [radius: number, height: number, paint: number])[]

/** How the painting is laid over a surface: plain, as a band around it, or seen from above. */
const [WHITE, BANDED, ABOVE] = [0, 1, 2]

/** A pot straight from the wheel. Its paint is mixed at the edges between two kinds, so those points come in pairs. */
function thrown(outline: Outline, columns: number, { from = 0, to = 1, wide = 1 }: { from?: number; to?: number; wide?: number } = {}): BufferGeometry {
  const rows = outline.length - 1
  const heights = outline.filter(([, , paint]) => paint === BANDED).map(([, height]) => height)
  const [low, high] = [Math.min(...heights), Math.max(...heights)]
  return sewn(
    net(rows, columns, (along, turn): Corner => {
      const [radius, height, paint] = outline[Math.round(along * rows)]
      const angle = turn * Math.PI * 2
      const place = new Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius)
      if (paint === BANDED) return { place, sheet: [0, turn, MathUtils.lerp(BAND[0], BAND[1], MathUtils.lerp(from, to, (height - low) / (high - low))), 0] }
      if (paint === ABOVE) return { place, sheet: [0, FACE.u + (place.x / wide) * FACE.radius, FACE.v - (place.z / wide) * FACE.radius, 0] }
      return { place, sheet: [0, PLAIN[0], PLAIN[1], 0] }
    }),
    rows,
    columns,
  )
}

/** A handle or a spout with one stroke of the brush along its back. */
function drawn(points: readonly Vector3[], thickness: readonly (readonly [number, number])[], rows: number, sides: number, flat = 1): BufferGeometry {
  const path = curve(points.map((point, i) => [i / (points.length - 1), point.x, point.y]))
  const thick = curve(thickness)
  const at = (along: number): Vector3 => {
    const [x, y] = path(along)
    return new Vector3(x, y, 0)
  }
  return sewn(
    net(rows, sides, (along, turn): Corner => {
      const middle = at(along)
      const way = at(Math.min(1, along + 0.01)).sub(at(Math.max(0, along - 0.01))).normalize()
      const out = new Vector3(way.y, -way.x, 0)
      const angle = turn * Math.PI * 2
      const [radius] = thick(along)
      const place = middle.addScaledVector(out, Math.cos(angle) * radius).add(new Vector3(0, 0, Math.sin(angle) * radius * flat))
      return { place, sheet: [0, MathUtils.lerp(STROKE.u[0], STROKE.u[1], along), MathUtils.lerp(STROKE.v[0], STROKE.v[1], Math.abs(turn * 2 - 1)), 0] }
    }),
    rows,
    sides,
  )
}

const smooth = (rows: readonly (readonly number[])[], steps: number, paint: number): Outline => {
  const at = curve(rows)
  return Array.from({ length: steps + 1 }, (_, i) => {
    const [radius, height] = at(i / steps)
    return [radius, height, paint] as const
  })
}

export function shapeTeacup(detail: number): BufferGeometry {
  const columns = Math.round(18 + detail * 38)
  const steps = Math.round(5 + detail * 8)
  const outside = smooth([[0, 0.36, -0.5], [0.12, 0.5, -0.42], [0.34, 0.7, -0.16], [0.66, 0.84, 0.24], [1, 0.95, 0.56]], steps, BANDED)
  const inside = smooth([[0, 0.92, 0.565], [0.3, 0.8, 0.26], [0.66, 0.62, -0.18], [0.86, 0.4, -0.37], [1, 0.01, -0.4]], steps, WHITE)
  const foot: Outline = [[0.01, -0.5, WHITE], [0.3, -0.5, WHITE], [0.32, -0.6, WHITE], [0.38, -0.6, WHITE], [0.4, -0.5, WHITE], [0.36, -0.5, WHITE]]
  const handle = drawn(
    [new Vector3(0.835, 0.32), new Vector3(1.08, 0.42), new Vector3(1.3, 0.2), new Vector3(1.12, -0.12), new Vector3(0.68, -0.2)],
    [[0, 0.075], [0.3, 0.055], [0.7, 0.055], [1, 0.08]],
    Math.round(8 + detail * 12),
    Math.round(5 + detail * 5),
    1.4,
  )
  return fitted(stitch([thrown(outside, columns), thrown(inside, columns), thrown(foot, columns), handle]))
}

export function shapePlate(detail: number): BufferGeometry {
  const columns = Math.round(24 + detail * 48)
  const steps = Math.round(5 + detail * 7)
  const face = smooth([[0, 0.99, 0.1], [0.3, 0.72, 0.045], [0.42, 0.62, 0.0], [0.5, 0.56, -0.045], [0.6, 0.5, -0.06], [1, 0.005, -0.06]], steps, ABOVE)
  const back: Outline = [[0.005, -0.1, WHITE], [0.42, -0.1, WHITE], [0.43, -0.15, WHITE], [0.48, -0.15, WHITE], [0.5, -0.1, WHITE], [0.64, -0.03, WHITE], [0.99, 0.065, WHITE], [1, 0.085, WHITE], [0.99, 0.1, WHITE]]
  return fitted(stitch([thrown(back, columns), thrown(face, columns, { wide: 1 })]))
}

export function shapeTeapot(detail: number): BufferGeometry {
  const columns = Math.round(20 + detail * 40)
  const steps = Math.round(7 + detail * 9)
  const body = smooth([[0, 0.36, -0.62], [0.12, 0.56, -0.54], [0.32, 0.76, -0.26], [0.52, 0.8, 0.02], [0.74, 0.66, 0.32], [1, 0.36, 0.5]], steps, BANDED)
  const foot: Outline = [[0.01, -0.62, WHITE], [0.34, -0.62, WHITE], [0.36, -0.7, WHITE], [0.42, -0.7, WHITE], [0.42, -0.6, WHITE]]
  const rim: Outline = [[0.36, 0.5, WHITE], [0.38, 0.55, WHITE], [0.33, 0.56, WHITE]]
  const lid = smooth([[0, 0.345, 0.55], [0.3, 0.3, 0.64], [0.7, 0.16, 0.71], [1, 0.06, 0.74]], Math.round(4 + detail * 4), BANDED)
  const knob = smooth([[0, 0.06, 0.73], [0.25, 0.06, 0.77], [0.5, 0.105, 0.83], [0.8, 0.09, 0.9], [1, 0.003, 0.93]], Math.round(4 + detail * 5), WHITE)
  const rows = Math.round(8 + detail * 12)
  const sides = Math.round(6 + detail * 6)
  const spout = drawn([new Vector3(0.62, -0.26), new Vector3(0.98, -0.12), new Vector3(1.1, 0.2), new Vector3(1.34, 0.44)], [[0, 0.2], [0.4, 0.13], [0.8, 0.08], [1, 0.085]], rows, sides)
  const handle = drawn([new Vector3(-0.6, 0.36), new Vector3(-0.98, 0.5), new Vector3(-1.24, 0.24), new Vector3(-1.1, -0.18), new Vector3(-0.7, -0.32)], [[0, 0.09], [0.35, 0.06], [0.7, 0.06], [1, 0.085]], rows, sides, 1.35)
  return fitted(stitch([thrown(body, columns), thrown(foot, columns), thrown(rim, columns), thrown(lid, columns, { from: 0.72, to: 1 }), thrown(knob, Math.round(columns / 2)), spout, handle]))
}

/** How far a spot is from the nearest crack. New cracks start at old ones, and none of them crosses another. */
const CRACKS = /* glsl */ `
float crackAt(vec3 spot, float luck) {
  vec3 q = spot + 0.05 * vec3(noise(spot * 4.0 + luck), noise(spot * 4.0 + luck + 7.0), noise(spot * 4.0 + luck + 13.0));
  float a = dot(q, vec3(0.79, 0.35, 0.5)) - 0.3 * sin(luck);
  float b = dot(q, vec3(-0.3, 0.2, 0.93)) + 0.25 * cos(luck * 1.7);
  float c = dot(q, vec3(0.55, -0.6, -0.58)) - 0.28;
  float d = dot(q, vec3(0.1, 0.25, -0.96)) - 0.2 * sin(luck * 2.3);
  float near = min(abs(a), a > 0.0 ? abs(b) : abs(d));
  if (a > 0.0 && b > 0.0) near = min(near, abs(c));
  if (a < 0.0 && d > 0.0) near = min(near, abs(c + 0.62));
  return near;
}
`

/** White glaze, blue paint, and gold wherever somebody has already mended it once. */
export const createChinaSurface = (pattern: Texture): MeshStandardMaterial =>
  createSurface({
    name: 'china',
    uniforms: { tPattern: { value: pattern } },
    tools: `uniform sampler2D tPattern;\n${NOISE}\n${CRACKS}`,
    skin: /* glsl */ `
      tone = texture2D(tPattern, vSheet.yz).rgb;
      tone *= 0.94 + 0.06 * noise(vSpot * 3.0);
      rough = 0.09;
      if (vLife.y > 0.6) {
        float crack = crackAt(vSpot, vLife.x * 40.0);
        float wide = 0.0085 + 0.004 * noise(vSpot * 14.0);
        float seam = 1.0 - smoothstep(wide * 0.75, wide * 1.25, crack);
        tone = mix(tone, vec3(0.98, 0.6, 0.16), seam);
        metal = seam;
        rough = mix(rough, 0.3, seam);
        // Gold is laid on thickly.
        bump = 0.35 * (1.0 - smoothstep(0.0, wide * 1.3, crack));
      }`,
  }, { envMapIntensity: 2.2 })

/** Silver, for somebody who takes a lot of sugar. */
export function buildSpoon(): HullBox {
  const spoon = createBuilding()
  /** Along Z: half the width, how deep it is, and how high its rim lies. */
  const shape = curve([
    [-20, 0.4, 0.05, 0.9], [-18.6, 3, 0.7, 0.7], [-15, 5.4, 1.9, 0.3], [-10, 6.1, 2.4, 0], [-5.4, 4.3, 1.6, 0.1], [-2.6, 1.7, 0.5, 0.8],
    [0, 1.05, 0.1, 1.5], [8, 0.95, 0.1, 2.2], [16, 1.3, 0.1, 1.4], [21, 2.1, 0.16, 0.3], [23.4, 1.7, 0.12, -0.3], [24.2, 0.3, 0.05, -0.5],
  ])
  const thick = 0.42
  const half = 9
  const ribs = Array.from({ length: 58 }, (_, i): Rib => {
    const z = MathUtils.lerp(-20, 24.2, i / 57)
    const [width, depth, rim] = shape(z)
    const across = Array.from({ length: half }, (__, k) => (k / (half - 1)) * 2 - 1)
    const under = across.map((x) => new Vector3(x * width, rim - depth * (1 - x * x) - thick * (1.1 - x * x * 0.7), z))
    const above = across.toReversed().map((x) => new Vector3(x * width * 0.97, rim - depth * (1 - x * x) + thick * 0.2, z))
    return [...under, ...above]
  })
  spoon.add('paint', loft(ribs), { swatch: SWATCH.main })
  return spoon
}
