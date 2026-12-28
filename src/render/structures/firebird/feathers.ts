import { type BufferGeometry, Color, MathUtils } from 'three'
import { coreOf } from '../../ships/kit/loft.ts'
import { block, turned } from '../../ships/kit/parts.ts'
import { cutPlate, type PlateStyle } from '../../ships/kit/plate.ts'
import { bodySkin, curve, type Skin, type Spot } from '../../ships/kit/skin.ts'
import { TONE } from '../../ships/kit/tones.ts'
import { STONE } from '../ancients.ts'
import { createSection, HEAVY, type Section } from '../structure.ts'
import { heatAlong } from './heat.ts'

// Feathers of stone barbs around a burning quill. They grow along the Z axis with their
// front facing up, and both halves are the same, so one shape serves both wings.

/** Meters. Feathers of other lengths are made by scaling. */
export const PLUME_LENGTH = 300
export const COVERT_LENGTH = 110
/** Where a plume carries its burning eye. It has to agree with `eyeSpots` in the rules. */
const EYE_AT = PLUME_LENGTH * 0.66

interface Feather {
  /** Position along the quill and half of the width there. */
  outline: readonly (readonly [number, number])[]
  length: number
  thickness: number
  barbs: number
  /** How far a barb leans towards the tip. */
  lean: number
}

const CHARRED = new Color('#37302c')
const stoneAt = (share: number): Color => new Color(STONE).lerp(CHARRED, MathUtils.smoothstep(share, 0.5, 1.1) * 0.8)

/** Plain feathers end in a rounded blade. */
export const buildPlume = (): Section =>
  grow({ outline: [[0, 5], [30, 9], [90, 15], [170, 20], [226, 21.5], [268, 15], [297, 1.5]], length: PLUME_LENGTH, thickness: 3.4, barbs: 12, lean: 19 })

/** These widen around the socket of an eye and end in a long point. */
export function buildEyedPlume(): Section {
  const plume = grow({
    outline: [[0, 5], [30, 8], [90, 13], [150, 19], [EYE_AT, 33], [228, 27], [258, 13], [298, 1.2]],
    length: PLUME_LENGTH,
    thickness: 3.8,
    barbs: 12,
    lean: 20,
  })
  const upright = (part: BufferGeometry) => part.rotateX(-Math.PI / 2).translate(0, 0, EYE_AT)
  plume.add('metal', upright(turned([[-6, 8], [-5, 24], [3, 27], [7, 25.5], [7.5, 23], [4, 20], [3, 6]], 32)), { color: TONE.gunmetal })
  plume.add('paint', upright(turned([[2, 24], [2, 30], [6.5, 30], [9, 27], [8, 23.5], [6, 23]], 32)), { color: STONE })
  // Claws around the rim hold the eye.
  for (let i = 0; i < 8; i++) {
    const claw = block(5, 5, 12, 1, 0.4).translate(0, 27.5, 12).rotateZ(((i + 0.5) / 8) * Math.PI * 2)
    plume.add('metal', upright(claw), { color: TONE.titanium })
  }
  return plume
}

export const buildCovert = (): Section =>
  grow({ outline: [[0, 6], [18, 12], [60, 17], [88, 14], [108, 1.4]], length: COVERT_LENGTH, thickness: 2.6, barbs: 5, lean: 14 })

function grow({ outline, length, thickness, barbs, lean }: Feather): Section {
  const feather = createSection()
  const widthAt = curve(outline)
  const skin = bodySkin((z) => {
    const [width] = widthAt(z)
    const slim = thickness * MathUtils.lerp(1, 0.25, MathUtils.clamp(z / length, 0, 1) ** 2)
    return { x: 0, y: 0, width, top: slim, bottom: slim, edge: 1 }
  })
  // The burning core shows in every gap between the barbs.
  const core = bodySkin((z) => {
    const [width] = widthAt(z)
    const slim = thickness * 0.55
    return { x: 0, y: 0, width: width * 0.86, top: slim, bottom: slim, edge: 1 }
  })
  feather.add('glow', heatAlong(coreOf(core, length * 0.02, length * 0.995, 0, 22, 14), ({ x, z }) => 0.95 - Math.abs(x) / 40 - (z / length) * 0.22))

  const first = length * 0.07
  const step = (length * 0.93 - first) / barbs
  for (let i = 0; i < barbs; i++) {
    const from = first + i * step
    const to = from + step
    // Barbs near the tip have no room to lean.
    const reach = Math.min(lean, (length - to) * 0.7)
    const outer = (share: number): Spot[] => [
      [from + 0.6, share * 81],
      [to, share * 81],
      [to + reach * 0.8, share * 38],
      [to + reach * 1.42, share * 7],
      [from + reach * 1.12, share * 5],
      [from + reach * 0.62, share * 38],
    ]
    const style: Partial<PlateStyle> = { ...HEAVY, lift: 0.7, depth: 1.8, gap: 0.75, bevel: 0.4, cut: 0, worn: 1.2, step: 15 }
    const color = stoneAt((from + reach) / length)
    for (const side of [1, -1]) feather.add('paint', cutPlate(skin, outer(side), style), { color, mirrored: true })
  }
  addQuill(feather, skin, length)
  return feather
}

/** Two rails with a line of light between them, on both faces. */
function addQuill(feather: Section, skin: Skin, length: number): void {
  const joints = [0, 0.24, 0.48, 0.7, 0.86].map((share) => share * length)
  const rail: Partial<PlateStyle> = { ...HEAVY, lift: 1.5, depth: 2.6, gap: 0.12, bevel: 0.3, cut: 0, step: 40 }
  for (const side of [1, -1]) {
    for (let i = 0; i < joints.length - 1; i++) {
      const [from, to] = [joints[i] + 0.6, joints[i + 1]]
      // Rails keep their width in meters while the feather around them gets wider.
      const inner = (z: number) => side * MathUtils.radToDeg(Math.acos(0.9 / skinWidth(skin, z)))
      const outer = (z: number) => side * MathUtils.radToDeg(Math.acos(Math.min(0.94, 3.4 / skinWidth(skin, z))))
      feather.add('metal', cutPlate(skin, [[from, inner(from)], [to, inner(to)], [to, outer(to)], [from, outer(from)]], rail), { color: TONE.titanium, mirrored: true })
    }
    for (let i = 0; i < joints.length - 1; i++) {
      const middle = (joints[i] + joints[i + 1]) / 2
      const line = block(1.5, 1.2, joints[i + 1] - joints[i], 0.2).translate(0, skin.at(middle, side * 90).y + side * 0.9, middle)
      feather.add('glow', heatAlong(line, () => 1))
    }
  }
}

const skinWidth = (skin: Skin, z: number): number => skin.at(z, 0).x
