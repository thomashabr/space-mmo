import { type BufferGeometry, MathUtils, type MeshStandardMaterial, Vector3 } from 'three'
import type { HullBox } from '../../ships/hulls/fittings.ts'
import { createDice } from '../../ships/kit/dice.ts'
import { around, hoop, pipe, turned } from '../../ships/kit/parts.ts'
import { SWATCH } from '../../ships/kit/plating.ts'
import { curve } from '../../ships/kit/skin.ts'
import { createBuilding } from '../../structures/building.ts'
import { type Corner, fitted, net, sewn, stitch } from '../sheets.ts'
import { createSurface } from '../surface.ts'

// Whatever got out of the cage, and what was left behind.

/** Half the width of the vane from the quill to the tip. */
const VANE = curve([[0, 0], [0.1, 0.02], [0.16, 0.12], [0.3, 0.19], [0.55, 0.23], [0.76, 0.25], [0.9, 0.2], [1, 0.07]])
/** The whole feather bends like a bow. */
const bow = (along: number): number => 0.2 - 0.42 * (along - 0.42) ** 2

const QUILL = 1

/** A feather along Y, its tip on top. */
export function shapeFeather(detail: number): BufferGeometry {
  const dice = createDice(23)
  const count = Math.round(20 + detail * 34)
  const barbs = [-1, 1].flatMap((side) => {
    let split = 0
    return Array.from({ length: count }, (_, i) => {
      const root = 0.12 + (i / count) * 0.87
      const [reach] = VANE(root)
      // Here and there the vane is torn open, and it never closes the same way.
      split = dice() < 0.11 ? (dice() - 0.3) * 0.16 : split * 0.8
      const lean = MathUtils.lerp(0.95, 0.42, root ** 2) + split
      const width = (0.87 / count) * 2.5
      const luck = dice()
      return net(3, 1, (out, across): Corner => {
        const far = out * reach * (0.93 + luck * 0.1)
        const angle = lean - out * 0.34
        const y = root * 2 - 1 + Math.cos(angle) * far * 0.9 + (across - 0.5) * width * (1 - out * 0.45)
        const place = new Vector3(side * Math.sin(angle) * far, y, bow(root) + far * far * 0.6 + luck * 0.004)
        return { place, sheet: [0, root, side * out, luck] }
      })
    })
  })
  const sides = detail ? 5 : 3
  const quill = net(detail ? 18 : 8, sides, (along, turn): Corner => {
    const slim = MathUtils.lerp(0.017, 0.003, along)
    return { place: new Vector3(Math.cos(turn * Math.PI * 2) * slim, along * 2 - 1, bow(along) + Math.sin(turn * Math.PI * 2) * slim), sheet: [QUILL, along, 0, 0] }
  })
  return fitted(stitch([...barbs, quill]))
}

/** The four birds of this system. The last one is only a rumor. */
export const createFeatherSurface = (): MeshStandardMaterial =>
  createSurface(
    {
      name: 'feather',
      motion: /* glsl */ `
        float swing = uTime * 0.7 + aLife.x * 25.0;
        float high = aSheet.y * aSheet.y;
        place.z += sin(swing + aSheet.y * 2.2) * 0.07 * high + sin(swing * 2.3 + aSheet.z * 3.0) * 0.012 * abs(aSheet.z);
        place.x += cos(swing * 0.8) * 0.045 * high;`,
      skin: /* glsl */ `
        float along = vSheet.y, out_ = abs(vSheet.z);
        float shimmer = pow(1.0 - edge, 2.0);
        rough = 0.46;
        if (vSheet.x > 0.5) {
          tone = vec3(0.8, 0.77, 0.66);
          glow = tone * 0.03;
        } else if (vLife.y < 0.25) {
          tone = mix(vec3(0.95, 0.66, 0.05), vec3(0.98, 0.9, 0.55), out_ * 0.6 + (1.0 - smoothstep(0.1, 0.35, along)) * 0.8);
        } else if (vLife.y < 0.5) {
          float scales = smoothstep(0.35, 0.7, sin(along * 46.0 + out_ * 5.0));
          tone = mix(vec3(0.1, 0.62, 0.2), vec3(0.03, 0.26, 0.75), smoothstep(0.45, 0.95, along));
          tone = mix(tone, vec3(0.015, 0.02, 0.03), scales * 0.75);
        } else if (vLife.y < 0.75) {
          float bars = smoothstep(-0.1, 0.25, sin(along * 40.0 - out_ * 4.0));
          tone = mix(vec3(0.8, 0.82, 0.82), vec3(0.14, 0.16, 0.19), bars);
        } else {
          vec2 eye = vec2(vSheet.z * 0.9, (along - 0.78) * 7.2);
          float ring = length(eye);
          vec3 green = mix(vec3(0.03, 0.4, 0.2), vec3(0.28, 0.5, 0.06), shimmer);
          vec3 bronze = mix(vec3(0.5, 0.24, 0.07), vec3(0.62, 0.42, 0.1), shimmer);
          vec3 teal = mix(vec3(0.0, 0.5, 0.62), vec3(0.05, 0.62, 0.42), shimmer);
          tone = mix(bronze, green, smoothstep(0.95, 1.08, ring));
          tone = mix(teal, tone, smoothstep(0.56, 0.64, ring));
          tone = mix(vec3(0.01, 0.015, 0.2), tone, smoothstep(0.27, 0.35, length(eye + vec2(0.0, 0.12))));
          rough = 0.26;
          glow = tone * 0.12 * shimmer;
        }
        tone *= 0.82 + 0.3 * vSheet.w;
        // Light falls right through a feather.
        glow += tone * 0.09;`,
    },
  )

/** Whatever was turned on a lathe lies on its side at first. */
const up = (part: BufferGeometry): BufferGeometry => part.rotateX(-Math.PI / 2)

/** Bronze, taller than a house. The clapper is a lamp, so that nobody has to ring it in the dark. */
export function buildBell(): HullBox {
  const bell = createBuilding()
  const cup = [[8.2, 0.4], [8.1, 1.8], [7.5, 3.4], [6.2, 4.5], [2.6, 5.1], [-1.6, 5.8], [-5.2, 7.1], [-7.8, 8.8], [-9, 9.6], [-9.6, 9.5], [-9.4, 8.9], [-7.4, 7.9], [-4.6, 6.3], [-1, 5.1], [3, 4.4], [6, 3.6], [7, 1.6], [7.1, 0.3]] as const
  bell.add('paint', up(turned(cup, 40)), { swatch: SWATCH.main })
  for (const [height, radius, wide] of [[5.4, 4.72, 0.3], [4.5, 4.84, 0.16], [-4.4, 6.84, 0.18], [-5.5, 7.3, 0.34], [-8, 9, 0.24]] as const) {
    bell.add('paint', up(hoop([[height - wide, radius - 0.2], [height - wide * 0.8, radius + 0.22], [height + wide * 0.8, radius + 0.18], [height + wide, radius - 0.2]], 40)), { swatch: SWATCH.second })
  }
  bell.add('paint', around(turned([[0, 0.5], [0.24, 0.42], [0.4, 0.1]], 8).rotateX(-Math.PI / 2 + 0.16).translate(0, 5.32, 0), 16).map((stud) => up(stud.translate(0, 0, 1.2))), { swatch: SWATCH.accent })
  const loops = Array.from({ length: 3 }, (_, i) => {
    const turn = (i / 3) * Math.PI
    const on = (reach: number, height: number) => new Vector3(Math.cos(turn) * reach, height, Math.sin(turn) * reach)
    return pipe([on(-1.9, 7.8), on(-2, 9.6), on(-1, 11.2), on(0, 11.6), on(1, 11.2), on(2, 9.6), on(1.9, 7.8)], 0.5, 8)
  })
  bell.add('paint', loops, { swatch: SWATCH.second })
  bell.add('metal', pipe([new Vector3(0, 6.6, 0), new Vector3(0.5, 0, 0.2), new Vector3(1.4, -7.4, 0.5)], 0.42, 8), { color: '#6b7377' })
  bell.add('glow', up(turned([[-1.9, 0.3], [-1.4, 1.3], [0, 1.9], [1.4, 1.3], [1.9, 0.3]], 16)).translate(1.55, -8.4, 0.55), { color: '#bfffe0' })
  return bell
}

const SEED = 0
const FLUFF = 1

/** A seed under its parachute. The wind that carries it comes from a star. */
export function shapeDandelion(detail: number): BufferGeometry {
  const dice = createDice(5)
  const grain = curve([[0, 0.002], [0.12, 0.05], [0.34, 0.075], [0.62, 0.05], [0.72, 0.013], [1, 0.011]])
  const rows = detail ? 16 : 7
  const sides = detail ? 8 : 4
  const seed = sewn(
    net(rows, sides, (along, turn): Corner => {
      const [radius] = grain(along)
      const ribs = 1 + 0.16 * Math.cos(turn * Math.PI * 2 * 4) * (along < 0.66 ? 1 : 0)
      const angle = turn * Math.PI * 2
      return { place: new Vector3(Math.cos(angle) * radius * ribs, MathUtils.lerp(-0.98, 0.22, along), Math.sin(angle) * radius * ribs), sheet: [SEED, along, turn, 0] }
    }),
    rows,
    sides,
  )
  const count = detail ? 46 : 18
  const hairs = Array.from({ length: count }, (_, i) => {
    // Evenly spread over a wide cone.
    const share = (i + 0.5) / count
    const open = MathUtils.lerp(0.28, 1.32, Math.sqrt(share)) + (dice() - 0.5) * 0.1
    const turn = i * 2.399963 + dice() * 0.2
    const reach = 0.86 + dice() * 0.1
    const way = new Vector3(Math.cos(turn) * Math.sin(open), Math.cos(open), Math.sin(turn) * Math.sin(open))
    const luck = dice()
    // Two crossed ribbons, so that a hair has a width from everywhere.
    const first = new Vector3().crossVectors(way, new Vector3(0.3, 1, 0.2)).normalize()
    const second = new Vector3().crossVectors(way, first).normalize()
    return stitch([first, second].map((aside) =>
      net(4, 1, (along, across): Corner => {
        const droop = along * along * 0.12
        const width = 0.075 * Math.sin(Math.min(1, along * 1.25 + 0.05) * Math.PI * 0.86)
        const place = way.clone().multiplyScalar(along * reach).addScaledVector(aside, (across - 0.5) * 2 * width)
        return { place: place.setY(place.y + 0.22 - droop), sheet: [FLUFF, along, across * 2 - 1, luck] }
      }),
    ))
  })
  return fitted(stitch([seed, ...hairs]))
}

export const createDandelionSurface = (): MeshStandardMaterial =>
  createSurface(
    {
      name: 'dandelion',
      motion: /* glsl */ `
        float swing = uTime * 0.6 + aLife.x * 21.0;
        float high = place.y + 1.0;
        place.x += sin(swing) * 0.05 * high * high;
        place.z += cos(swing * 0.83) * 0.05 * high * high;
        if (aSheet.x > 0.5) place.xz *= 1.0 + 0.05 * sin(swing * 1.7 + aSheet.w * 4.0) * aSheet.y;`,
      skin: /* glsl */ `
        if (vSheet.x < 0.5) {
          tone = mix(vec3(0.2, 0.11, 0.05), vec3(0.62, 0.56, 0.44), smoothstep(0.62, 0.8, vSheet.y));
          rough = 0.7;
        } else {
          float aside = abs(vSheet.z);
          float stem = 1.0 - smoothstep(0.06, 0.16, aside);
          float down = smoothstep(0.1, 0.8, sin(vSheet.y * 120.0 + aside * 9.0 + vSheet.w * 20.0) * 0.5 + 0.5) * (1.0 - aside);
          alpha = clamp(max(stem * 0.95, down * 0.5), 0.0, 1.0);
          tone = mix(tint, vec3(1.0), 0.6);
          rough = 0.8;
          // Backlit fluff is brighter than anything else about it.
          glow = mix(tint, vec3(1.0), 0.5) * (0.1 + 0.22 * vSheet.y);
        }`,
    },
    { transparent: true, depthWrite: false },
  )
