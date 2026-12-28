import { type BufferGeometry, Color, MathUtils, Matrix4, Vector3 } from 'three'
import { HEART } from '../../../sim/firebird.ts'
import { clad, evenly, limb } from '../../ships/kit/cladding.ts'
import { coreOf } from '../../ships/kit/loft.ts'
import { block, pipe, turned } from '../../ships/kit/parts.ts'
import { cutPlate } from '../../ships/kit/plate.ts'
import { bodySkin, curve, Skin, type Spot } from '../../ships/kit/skin.ts'
import { TONE } from '../../ships/kit/tones.ts'
import { DARK_STONE, SLAB, STONE } from '../ancients.ts'
import { curvedBone } from '../parts.ts'
import { createSection, type Section } from '../structure.ts'
import { heatAlong } from './heat.ts'

// The trunk of the Firebird, upright, chest towards -Z. It follows the spheres in
// src/sim/firebird.ts, so shots stop where the eye expects them to.

const heart = new Vector3(HEART.x, HEART.y, HEART.z)
/** Radius of the hollow in his chest. */
const HOLLOW = 37
/** Turns a body along Z upright: heights stay heights, 90 degrees is the chest. */
const UPRIGHT = new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0, -1), new Vector3(0, 1, 0))

// Height, half of the width, depth of the chest and of the back, and how far the middle lies in front of the spine.
const profile = curve([
  [-122, 11, 13, 11, -14], [-100, 23, 22, 21, -9], [-62, 33, 31, 28, -7], [-20, 43, 41, 34, -5], [22, 53, 51, 40, -4],
  [58, 50, 47, 38, -3], [92, 37, 35, 32, 0], [116, 24, 24, 24, 4], [134, 17, 18, 18, 9], [156, 13, 13, 13, 13],
])
const trunk = bodySkin((height) => {
  const [width, chest, back, forward] = profile(height)
  return { x: 0, y: forward, width, top: chest, bottom: back, edge: 1 }
}).placed(UPRIGHT)

const fromHeart = ({ x, y }: Vector3): number => Math.hypot(x - heart.x, y - heart.y)

export function buildBody(): Section {
  const body = createSection()
  addCore(body)
  addScales(body)
  addHollow(body)
  addBack(body)
  addShoulders(body)
  addTalons(body)
  return body
}

/** The fire inside. It steps back where the chest is hollow. */
function addCore(body: Section): void {
  const dented = new Skin(
    (height, degrees) => {
      const point = trunk.at(height, degrees)
      if (point.z < 0) point.z = Math.max(point.z, MathUtils.lerp(-2, -60, MathUtils.smoothstep(fromHeart(point), HOLLOW - 6, HOLLOW + 1)))
      return point
    },
    [0.01, 0.6],
    -1,
  )
  const core = coreOf(dented, -118, 152, 2.4, 64, 60)
  body.add('glow', heatAlong(core, (point) => 0.98 - point.distanceTo(heart) / 190))
}

/** Pointed scales from the neck down, each row half a scale aside and lying over the one below. */
function addScales(body: Section): void {
  const rows = [146, 134, 121, 106, 90, 73, 56, 39, 22, 5, -12, -29, -46, -62, -77, -91, -104]
  const dark = new Color(DARK_STONE)
  rows.forEach((top, row) => {
    const length = (top - (rows[row + 1] ?? top - 12)) * 1.42
    const bottom = top - length
    const [width] = profile(top)
    const count = Math.max(8, Math.round(((width * Math.PI * 2) / 25) * 0.5) * 2)
    const half = 180 / count
    // The lower end stands off, so the next row slips under it.
    const lifted = trunk.raised((height) => MathUtils.mapLinear(height, top, bottom, -0.4, 3.2))
    for (let i = 0; i < count; i++) {
      const middle = 90 + half * (2 * i + (row % 2))
      const spot = trunk.at((top + bottom) / 2, middle)
      if (spot.z < 0 && fromHeart(spot) < HOLLOW + 4) continue
      const outline: Spot[] = [
        [top, middle - half], [top, middle + half], [MathUtils.lerp(top, bottom, 0.62), middle + half * 0.96],
        [bottom, middle], [MathUtils.lerp(top, bottom, 0.62), middle - half * 0.96],
      ]
      const shade = MathUtils.clamp(0.1 + (spot.z > 0 ? 0.62 : 0) + MathUtils.smoothstep(-spot.y, 20, 110) * 0.5 + ((i * 7 + row * 3) % 5) * 0.05, 0, 1)
      const color = new Color(STONE).lerp(dark, shade)
      body.add('paint', cutPlate(lifted, outline, { ...SLAB, lift: 0.8, depth: 2.6, gap: 0.42, bevel: 0.5, cut: 0, step: 14 }), { color })
    }
  })
}

const aroundHeart = (part: BufferGeometry) => part.translate(heart.x, heart.y, 0)

/** The furnace sits in a bowl behind two doors. */
function addHollow(body: Section): void {
  body.add('metal', aroundHeart(turned([[0, 40], [-46, 41], [-52, 38], [-50, 35], [-34, 33], [-18, 25], [-8, 12], [-6, 0.5]], 40)), { color: TONE.graphite })
  body.add('paint', aroundHeart(turned([[-43, 38], [-43, 45], [-50, 46], [-56, 42.5], [-55, 37.5], [-49, 36.4]], 44)), { color: STONE })
  for (let i = 0; i < 12; i++) {
    const tooth = block(6, 7, 9, 1.2, 0.6).rotateY(Math.PI).translate(0, 41, -56).rotateZ(((i + 0.5) / 12) * Math.PI * 2)
    body.add('metal', aroundHeart(tooth), { color: TONE.titanium })
    const vein = block(1.6, 1.2, 40, 0.3).translate(0, 30, -30).rotateZ((i / 12) * Math.PI * 2)
    body.add('glow', heatAlong(aroundHeart(vein), ({ z }) => MathUtils.mapLinear(z, -50, -10, 0.5, 1)))
  }
  // Arteries carry the heat into the shoulders and down to the tail.
  for (const points of [
    [new Vector3(30, 52, -47), new Vector3(38, 66, -42), new Vector3(42, 82, -26), new Vector3(44, 92, -8)],
    [new Vector3(20, -10, -45), new Vector3(18, -36, -42), new Vector3(12, -66, -36), new Vector3(6, -96, -26)],
  ]) {
    body.add('metal', pipe(points, 2.6, 8), { color: TONE.copper, mirrored: true })
  }
}

/** A ridge of thorns over the spine. */
function addBack(body: Section): void {
  for (let i = 0; i < 9; i++) {
    const height = 108 - i * 24
    const { point, normal } = trunk.frame(height, -90)
    const size = 1 - Math.abs(i - 3) * 0.08
    const thorn = block(6 * size, 13 * size, 24 * size, 1.4, 0.18).lookAt(new Vector3(0, -0.72, 0).addScaledVector(normal, 0.7))
    body.add('paint', thorn.translate(point.x, point.y - 3, point.z + 11 * size), { color: STONE })
    body.add('metal', block(12 * size, 15 * size, 7, 1.2).translate(point.x, point.y, point.z + 1), { color: TONE.gunmetal })
  }
}

function addShoulders(body: Section): void {
  const [inner, outer] = [new Vector3(22, 86, 3), new Vector3(66, 97, 8)]
  const length = inner.distanceTo(outer)
  const skin = limb(inner, outer, (z) => {
    const swell = Math.sin(MathUtils.clamp(z / length, 0, 1) * Math.PI * 0.86 + 0.32)
    const radius = 12 + swell * 17
    return { x: 0, y: 0, width: radius, top: radius, bottom: radius, edge: 1 }
  })
  body.add('glow', heatAlong(coreOf(skin, 2, length, 2.4, 12, 28), () => 0.8), { mirrored: true })
  // Three rows of plates open like a fan towards the arm.
  clad(body, skin, {
    rows: [4, 18, 31, length + 1],
    columns: evenly(-180, 180, 9),
    style: { ...SLAB, lift: 2.4, step: 12 },
    tone: (row, column) => ((row + column) % 3 === 2 ? DARK_STONE : STONE),
    mirrored: true,
  })
  const cuff = turned([[-4, 15], [-3, 21], [4, 21], [5, 15]], 28).lookAt(new Vector3().subVectors(outer, inner)).translate(outer.x, outer.y, outer.z)
  body.add('metal', cuff, { color: TONE.titanium, mirrored: true })
}

/** Folded legs with three claws in front and one behind. */
function addTalons(body: Section): void {
  const [hip, knee, ankle] = [new Vector3(20, -74, -10), new Vector3(31, -104, -34), new Vector3(27, -132, -20)]
  for (const [from, to, thick, thin] of [[hip, knee, 15, 10], [knee, ankle, 9, 6]] as const) {
    const length = from.distanceTo(to)
    const skin = limb(from, to, (z) => {
      const radius = MathUtils.lerp(thick, thin, z / length)
      return { x: 0, y: 0, width: radius, top: radius, bottom: radius, edge: 1 }
    })
    body.add('metal', coreOf(skin, 0, length, 1.6, 6, 16), { color: TONE.graphite, mirrored: true })
    clad(body, skin, { rows: evenly(1, length - 1, 2), columns: evenly(-180, 180, 5), style: { ...SLAB, lift: 1, depth: 2.4, step: 10 }, tone: (row) => (row === 0 ? STONE : DARK_STONE), mirrored: true })
  }
  body.add('metal', turned([[-5, 6], [-4, 9], [4, 9], [5, 6]], 16).rotateY(Math.PI / 2).translate(ankle.x, ankle.y, ankle.z), { color: TONE.titanium, mirrored: true })
  for (const turn of [-34, 0, 34, 180]) {
    const claw = curvedBone(new Vector3(), 17, 96, -14, 8, 8).translate(0, -17, 0).rotateY(MathUtils.degToRad(90 + turn))
    body.add('paint', claw.translate(ankle.x, ankle.y, ankle.z), { color: DARK_STONE, mirrored: true })
  }
}

/** The right half of the doors in front of the furnace, measured from its hinge. Ribs of both halves mesh like fingers. */
export const DOOR_HINGE = new Vector3(39, 26, -44)

export function buildDoor(): Section {
  const door = createSection()
  for (let i = 0; i < 6; i++) {
    const height = -30 + i * 12
    // Ribs lie on a flat dome over the furnace, so they are shorter near its top and bottom.
    const reach = Math.sqrt(42 ** 2 - height ** 2)
    const rib = curvedBone(new Vector3(), reach, -4, 97 - Math.abs(height) * 0.3, 8.5, 9.5).rotateX(-Math.PI / 2).scale(1, 1, 0.76)
    door.add('paint', rib.translate(-DOOR_HINGE.x, height, 0), { color: i % 2 ? STONE : DARK_STONE })
  }
  door.add('metal', turned([[-38, 2], [-37, 4.4], [37, 4.4], [38, 2]], 14).rotateX(Math.PI / 2), { color: TONE.titanium })
  return door
}
