import { type BufferGeometry, MathUtils, type MeshStandardMaterial, Vector3 } from 'three'
import { at, type HullBox } from '../../ships/hulls/fittings.ts'
import { loft, type Rib } from '../../ships/kit/loft.ts'
import { beam, block, pipe, turned } from '../../ships/kit/parts.ts'
import { SWATCH } from '../../ships/kit/plating.ts'
import { curve } from '../../ships/kit/skin.ts'
import { createBuilding } from '../../structures/building.ts'
import { type Corner, fitted, net, sewn, stitch } from '../sheets.ts'
import { createSurface } from '../surface.ts'

// Things that somebody has made with a lot of patience and let go with a wish.

/** A sail full of wind that has not blown for a long time. */
function sail(width: number, height: number, belly: number): BufferGeometry {
  const steps = 6
  const side = (y: number, x: number, lift: number): Vector3 => {
    const wide = (width / 2) * (1 - 0.16 * y)
    return new Vector3(x * wide, y * height, -belly * (1 - x * x) * Math.sin((0.12 + y * 0.8) * Math.PI) + lift)
  }
  return loft(
    Array.from({ length: 6 }, (_, row): Rib => {
      const across = Array.from({ length: steps + 1 }, (__, i) => (i / steps) * 2 - 1)
      return [...across.map((x) => side(row / 5, x, 0)), ...across.toReversed().map((x) => side(row / 5, x, 0.09))]
    }),
  )
}

/** A ship in a bottle, from a time when ships needed water. */
export function buildBottle(): HullBox {
  const bottle = createBuilding()
  bottle.add('glass', turned([[-10.4, 0.6], [-10.6, 4.2], [-10.1, 5.4], [-9, 5.8], [3.6, 5.8], [5.6, 5.2], [7.4, 3.4], [8.8, 2.2], [10.4, 1.9], [14, 1.8], [14.1, 2.5], [15, 2.6], [15.2, 1.9]], 34))
  bottle.add('paint', turned([[13.4, 1.4], [13.6, 1.62], [16.6, 1.8], [16.8, 1.6]], 16), { swatch: SWATCH.accent })
  bottle.add('metal', pipe([at(2.1, 0, 12.6), at(0, 2.1, 12.7), at(-2.1, 0, 12.6), at(0, -2.1, 12.5), at(2.1, 0, 12.6)], 0.2, 5), { color: '#b9ad9b' })
  // The sea is painted putty and has had the same waves for ages.
  const sea = Array.from({ length: 19 }, (_, i): Rib => {
    const z = MathUtils.lerp(-10, 5, i / 18)
    const level = -2.5
    // Near its ends the glass is too narrow for any water, so the sea ends just above its own level.
    const round = 5.5 * Math.sqrt(Math.max(0.25, 1 - ((z - 1) / 11.4) ** 6))
    const half = Math.sqrt(Math.max(0.1, round * round - level * level))
    const top = Array.from({ length: 9 }, (__, k) => {
      const x = MathUtils.lerp(half, -half, k / 8)
      return new Vector3(x, level + 0.28 * Math.sin(z * 1.9 + x * 0.6) * Math.cos(x * 1.2), z)
    })
    const under = Array.from({ length: 7 }, (__, k) => {
      const angle = MathUtils.lerp(Math.PI + Math.asin(-level / round), Math.PI * 2 - Math.asin(-level / round), (k + 0.5) / 7)
      return new Vector3(Math.cos(angle) * round, Math.sin(angle) * round, z)
    })
    return [...top, ...under]
  })
  bottle.add('paint', loft(sea), { swatch: SWATCH.second })
  const lines = curve([[-7.4, 0.1, 0.2, -0.4], [-6, 1, 0.7, -0.75], [-3, 1.5, 0.95, -1.05], [0.6, 1.5, 1.15, -1.05], [2.4, 1.2, 1.7, -0.75], [3, 1, 1.8, -0.3]])
  const ship = Array.from({ length: 16 }, (_, i): Rib => {
    const z = MathUtils.lerp(-7.4, 3, i / 15)
    const [half, deck, keel] = lines(z)
    return [[half, deck], [half * 0.94, deck * 0.2], [half * 0.5, keel * 0.8], [0, keel], [-half * 0.5, keel * 0.8], [-half * 0.94, deck * 0.2], [-half, deck], [0, deck - 0.1]].map(([x, y]) => new Vector3(x, y - 2, z))
  })
  bottle.add('paint', loft(ship), { swatch: SWATCH.dark })
  for (const [z, top] of [[-4.8, 3.9], [-1.6, 4.7], [1.4, 3.3]]) {
    const height = top + 0.6
    const yards = [0.16, 0.52, 0.8].map((share) => beam(at(-1.9 + share, share * height - 0.7, z - 0.1), at(1.9 - share, share * height - 0.7, z - 0.1), 0.1, 0.1))
    bottle.add('paint', [beam(at(0, -1.4, z), at(0, top, z + 0.2), 0.16, 0.16), ...yards], { swatch: SWATCH.dark })
    bottle.add('paint', [sail(3.3, height * 0.34, 0.7).translate(0, 0.16 * height - 0.6, z - 0.2), sail(2.6, height * 0.26, 0.55).translate(0, 0.53 * height - 0.6, z - 0.2)], { swatch: SWATCH.main })
  }
  bottle.add('paint', beam(at(0, -1.7, -7), at(0, -0.4, -9.4), 0.14, 0.14), { swatch: SWATCH.dark })
  bottle.add('paint', block(0.04, 0.34, 1, 0.01).translate(0, 4.85, -1), { swatch: SWATCH.accent })
  return bottle
}

/** Green glass from an old bottle: clear in the middle, dark along its outline. */
export const createBottleGlass = (): MeshStandardMaterial =>
  createSurface(
    {
      name: 'bottle glass',
      skin: /* glsl */ `
        float thick = pow(edge, 2.4);
        tone = mix(vec3(0.3, 0.62, 0.5), vec3(0.03, 0.17, 0.13), thick);
        alpha = mix(0.07, 0.72, thick);
        rough = 0.04;
        glow = vec3(0.1, 0.32, 0.24) * thick * 0.35;`,
    },
    { transparent: true, depthWrite: false, envMapIntensity: 3 },
  )

const [PAPER, TRIM] = [0, 1]
const GORES = 12

/** Trim around the openings, turned from radius and height. */
const trim = (outline: readonly (readonly [number, number])[], sides: number): BufferGeometry =>
  sewn(
    net(outline.length - 1, sides, (along, turn): Corner => {
      const [radius, height] = outline[Math.round(along * (outline.length - 1))]
      const angle = turn * Math.PI * 2
      return { place: new Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius), sheet: [TRIM, along, turn, 0] }
    }),
    outline.length - 1,
    sides,
  )

/** A paper lantern with a wish inside. */
export function shapeLantern(detail: number): BufferGeometry {
  const barrel = curve([[0, 0.24, -0.62], [0.1, 0.42, -0.57], [0.3, 0.62, -0.32], [0.5, 0.68, 0], [0.7, 0.62, 0.32], [0.9, 0.42, 0.57], [1, 0.24, 0.62]])
  const rows = Math.round(8 + detail * 16)
  const columns = GORES * (detail ? 4 : 1)
  const paper = sewn(
    net(rows, columns, (along, turn): Corner => {
      const [radius, height] = barrel(along)
      // Paper sinks in between the ribs that carry it.
      const sag = 1 - 0.045 * Math.sin(turn * GORES * Math.PI) ** 2 * Math.sin(along * Math.PI)
      const angle = turn * Math.PI * 2
      return { place: new Vector3(Math.cos(angle) * radius * sag, height, Math.sin(angle) * radius * sag), sheet: [PAPER, along, turn, 0] }
    }),
    rows,
    columns,
  )
  const sides = detail ? 18 : 8
  const cap = trim([[0.2, 0.6], [0.29, 0.6], [0.3, 0.68], [0.24, 0.72], [0.06, 0.74], [0.05, 0.84], [0.001, 0.86]], sides)
  const foot = trim([[0.001, -0.8], [0.06, -0.78], [0.07, -0.72], [0.26, -0.7], [0.3, -0.66], [0.29, -0.6], [0.2, -0.6]], sides)
  const threads = Array.from({ length: detail ? 9 : 3 }, (_, i) => {
    const angle = (i / (detail ? 9 : 3)) * Math.PI * 2
    return net(3, 3, (along, turn): Corner => {
      const spread = 0.02 + along * 0.05
      const slim = 0.012
      return { place: new Vector3(Math.cos(angle) * spread + Math.cos(turn * Math.PI * 2) * slim, -0.79 - along * 0.21, Math.sin(angle) * spread + Math.sin(turn * Math.PI * 2) * slim), sheet: [TRIM, along, 0, 1] }
    })
  })
  return fitted(stitch([paper, cap, foot, ...threads]))
}

export const createLanternSurface = (): MeshStandardMaterial =>
  createSurface({
    name: 'lantern',
    motion: /* glsl */ `
      float swing = uTime * 0.9 + aLife.x * 23.0;
      place.x += sin(swing) * 0.05 * (1.0 - place.y);
      place.z += cos(swing * 0.8) * 0.05 * (1.0 - place.y);
      if (aSheet.x > 0.5 && aSheet.w > 0.5) place.x += sin(swing * 1.6 - aSheet.y * 2.0) * 0.05 * aSheet.y;`,
    skin: /* glsl */ `
      if (vSheet.x < 0.5) {
        float ribs = smoothstep(0.86, 0.99, abs(cos(vSheet.z * ${(GORES * Math.PI).toFixed(4)})));
        float hoops = smoothstep(0.93, 1.0, abs(cos(vSheet.y * 28.27)));
        // A flame that has no air and does not mind.
        float flicker = 0.9 + 0.1 * sin(uTime * 2.3 + vLife.x * 50.0) * sin(uTime * 3.7 + vLife.x * 20.0);
        float core = exp(-pow((vSheet.y - 0.42) * 2.3, 2.0));
        // The wish: a moon over water, painted twice.
        vec2 sign_ = vec2(fract(vSheet.z * 2.0 + 0.25) - 0.5, vSheet.y - 0.55) * vec2(3.4, 2.5);
        float moon = smoothstep(0.02, 0.0, abs(length(sign_ - vec2(0.0, 0.1)) - 0.3) - 0.035);
        float waves = smoothstep(0.03, 0.0, abs(sign_.y + 0.42 + 0.05 * sin(sign_.x * 16.0)) - 0.02) * step(abs(sign_.x), 0.42);
        waves = max(waves, smoothstep(0.03, 0.0, abs(sign_.y + 0.56 + 0.05 * sin(sign_.x * 16.0 + 2.0)) - 0.02) * step(abs(sign_.x), 0.3));
        float ink = max(moon, waves);
        tone = tint * 0.5;
        rough = 0.85;
        glow = mix(tint, vec3(1.0), core * 0.55) * (0.22 + 1.15 * core) * flicker;
        glow *= (1.0 - ribs * 0.6) * (1.0 - hoops * 0.25) * (1.0 - ink * 0.86) * (1.0 - edge * 0.45);
      } else {
        tone = mix(vec3(0.05, 0.05, 0.06), tint * 0.5, vSheet.w);
        rough = 0.4;
        metal = 1.0 - vSheet.w;
        glow = tint * 0.12 * vSheet.w;
      }`,
  })
