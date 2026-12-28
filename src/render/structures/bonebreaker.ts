import { MathUtils, Vector3 } from 'three'
import { type Cladding, clad, evenly, limb, windowsOn } from '../ships/kit/cladding.ts'
import { coreOf } from '../ships/kit/loft.ts'
import { patch } from '../ships/kit/outline.ts'
import { beam, block, pipe, turned } from '../ships/kit/parts.ts'
import { cutPlate } from '../ships/kit/plate.ts'
import { bodySkin, curve, type Section as CrossSection, type Skin, type Spot } from '../ships/kit/skin.ts'
import { EMBER, TONE } from '../ships/kit/tones.ts'
import { PIRATE_PAINT } from '../ships/pirate-paint.ts'
import { addNozzle, curvedBone, hoop } from './parts.ts'
import { createSection, HEAVY, type Section } from './structure.ts'

// The bone breaker: the skeleton of a vulture four hundred meters long with a
// burning heart between its ribs. It follows the spheres in src/sim/giant-specs.ts,
// so shots stop where the eye expects them to.

const { bone, rust, slate, charcoal } = PIRATE_PAINT

export const BONEBREAKER_NOZZLES = [new Vector3(14, 6, 186), new Vector3(-14, 6, 186), new Vector3(0, 27, 184)]
export const BONEBREAKER_NOZZLE_RADIUS = 9.5

export const buildBonebreaker = (): Section[] => {
  const wing = buildWing()
  return [buildHead(), buildTrunk(), wing, wing.mirror(), buildStern()]
}

/** A body along the Z axis from rows of position, half width, height above and below the middle, and middle. */
const hull = (rows: readonly (readonly number[])[], edge = 0.86): Skin => {
  const at = curve(rows)
  return bodySkin((z): CrossSection => {
    const [width, top, bottom, y] = at(z)
    return { x: 0, y, width, top, bottom, edge }
  })
}

function buildHead(): Section {
  const head = createSection()
  const skin = hull([
    [-229, 0.8, 1, 1, -22], [-216, 5, 6, 4, -11], [-200, 9, 9, 7, -3], [-183, 14, 13, 10, 4], [-172, 18, 17, 13, 8],
    [-156, 20, 19, 15, 10], [-141, 16, 16, 13, 12], [-132, 9, 9, 9, 14],
  ])
  head.add('metal', coreOf(skin, -226, -134, 1.3, 16, 28), { color: TONE.soot })

  // The beak is one long hooked blade of bare bone, split in the middle by its mouth.
  clad(head, skin, {
    rows: [-227, -212, -197, -181],
    columns: [-4, 34, 90],
    style: { ...HEAVY, lift: 0.9, cut: 0, gap: 0.16, step: 6 },
    tone: () => bone,
    mirrored: true,
  })
  clad(head, skin, { rows: [-218, -200, -183], columns: [-90, -22], style: { ...HEAVY, lift: 0.3, step: 6 }, tone: () => slate, mirrored: true })
  // Brow, cheeks and crown around the eyes
  head.add('paint', [
    cutPlate(skin, [[-181, 44], [-181, 90], [-140, 90], [-146, 52], [-160, 40]], { ...HEAVY, lift: 2.4, depth: 3.6, step: 7 }),
    cutPlate(skin, [[-180, -26], [-180, 6], [-168, 14], [-138, 22], [-138, -26]], { ...HEAVY, lift: 1.6, step: 7 }),
  ], { ...charcoal, mirrored: true })
  head.add('paint', cutPlate(skin, [[-176, 62], [-176, 78], [-146, 82], [-152, 62]], { ...HEAVY, lift: 3.4, depth: 1.4, step: 7 }), { ...rust, mirrored: true })
  head.add('paint', cutPlate(skin, patch(-172, -138, -88, -32), { ...HEAVY, step: 7 }), { ...slate, mirrored: true })
  head.add('glow', cutPlate(skin, [[-176, 18], [-172, 38], [-158, 37], [-150, 26], [-160, 18]], { ...HEAVY, lift: -0.5, depth: 1, cut: 0, step: 5 }), { mirrored: true })
  // Tubes from the throat into the neck
  for (const x of [4, 9]) {
    const throat = pipe([new Vector3(x, -2, -146), new Vector3(x * 1.3, -3, -128), new Vector3(x, 6, -104), new Vector3(x * 0.8, 14, -80)], 1.5, 8)
    head.add('metal', throat, { color: TONE.copper, mirrored: true })
  }
  for (const [i, z] of [-126, -113, -100, -87].entries()) {
    const y = 14 + i * 3.6
    const vertebra = turned([[-6, 6], [-5, 11], [-1, 13], [3, 13], [5.4, 10], [6, 6]], 14).translate(0, y, z)
    head.add('metal', vertebra, { color: TONE.gunmetal })
    head.add('paint', block(5, 13, 8, 1, 0.8).translate(12.5, y + 1, z), { ...(i % 2 ? charcoal : slate), mirrored: true })
  }
  return head
}

function buildTrunk(): Section {
  const trunk = createSection()
  const spine = hull([[-82, 9, 9, 8, 27], [-66, 15, 14, 12, 28], [0, 15, 14, 12, 26], [60, 16, 14, 13, 23], [98, 19, 17, 15, 19]])
  trunk.add('metal', coreOf(spine, -81, 97, 1.5, 20, 26), { color: TONE.graphite })
  clad(trunk, spine, {
    rows: evenly(-80, 96, 11),
    columns: [-50, -8, 34, 72],
    style: HEAVY,
    tone: (row, column) => ((row * 5 + column * 3) % 11 === 4 ? null : column === 2 ? slate : charcoal),
    mirrored: true,
  })
  // Thorns along the back. They step aside for the turret and its neighbours.
  for (const z of [-68, -52, -36, -20, -4, 12, 28, 62, 78]) {
    const thorn = block(5, 13, 9, 1.2, 0.35).rotateX(-1.2).translate(0, 43, z)
    trunk.add('paint', thorn, { ...bone })
    trunk.add('metal', block(8, 5, 12, 1).translate(0, 38, z), { color: TONE.gunmetal })
  }

  // Ribs hold the heart. Their gaps are wide enough to shoot through.
  const middle = new Vector3(0, -12, 0)
  for (let i = 0; i < 7; i++) {
    const z = -50 + i * 13
    const reach = 41 - Math.abs(i - 3) * 0.7
    trunk.add('paint', curvedBone(middle.clone().setZ(z), reach, 66, -64, 6.4, 7), { ...bone, mirrored: true })
    trunk.add('metal', block(8, 8, 8.6, 1).translate(16, 23, z), { color: TONE.steel, mirrored: true })
  }
  const keel = [new Vector3(17.5, -48, -54), new Vector3(18, -48.5, 32)] as const
  trunk.add('metal', beam(...keel, 3, 4), { color: TONE.gunmetal, mirrored: true })
  // Hot ducts carry the heat of the heart to both ends of the spine.
  for (const z of [-34, 14]) {
    const duct = pipe([new Vector3(5, 4, z * 0.6), new Vector3(9, 12, z), new Vector3(8, 16, z * 1.7)], 2.1, 10)
    trunk.add('metal', duct, { color: TONE.copper, mirrored: true })
  }
  trunk.add('glow', windowsOn(spine, evenly(-66, 88, 15).map((z): Spot => [z, -29]), [3.4, 0.9, 3]), { color: EMBER, mirrored: true })
  return trunk
}

/** The right wing. Two bones with a joint in between and feathers of steel along their back edge. */
function buildWing(): Section {
  const wing = createSection()
  const shoulder = new Vector3(14, 29, -60)
  const joint = new Vector3(120, 46, -28)
  const tip = new Vector3(203, 16, 82)
  const inner = shoulder.distanceTo(joint)
  const outer = joint.distanceTo(tip)
  const innerSkin = limb(shoulder, joint, (z) => flat(MathUtils.lerp(13, 10.5, z / inner), MathUtils.lerp(9, 7, z / inner)))
  const outerSkin = limb(joint, tip, (z) => flat(MathUtils.lerp(10.5, 3.4, (z / outer) ** 1.3), MathUtils.lerp(7, 2.4, z / outer)))

  const clothe = (skin: Skin, length: number, count: number, tone: Cladding['tone']) => {
    wing.add('metal', coreOf(skin, 1, length - 1, 1.3, 12, 22), { color: TONE.graphite })
    // Degrees around a bone: 0 is its front edge, 90 the top, 180 the back.
    clad(wing, skin, { rows: evenly(2, length - 2, count), columns: [-62, 3, 62, 118], style: { ...HEAVY, step: 8 }, tone })
    clad(wing, skin, { rows: evenly(2, length - 2, count), columns: [-178, -120, -64], style: { ...HEAVY, step: 8 }, tone: (row) => (row % 3 === 1 ? null : charcoal) })
  }
  clothe(innerSkin, inner, 6, (row, column) => (column === 0 ? slate : column === 1 ? (row % 2 ? charcoal : slate) : row === 3 ? null : charcoal))
  clothe(outerSkin, outer, 8, (row, column) => (column === 1 ? (row === 2 || row === 5 ? rust : charcoal) : slate))
  // The front edge glows like the claws of the small raiders.
  for (const [skin, length] of [[innerSkin, inner], [outerSkin, outer]] as const) {
    const edge = [0.06, 0.3, 0.6, 0.96].map((share) => skin.at(share * length, 0))
    wing.add('glow', pipe(edge, 0.9, 6), { color: EMBER })
  }

  // The joint carries a generator, so it is a massive drum.
  wing.add('metal', turned([[-12, 6], [-11, 13], [-4, 15], [4, 15], [11, 13], [12, 6]], 22).rotateX(Math.PI / 2).translate(122, 46, -27), { color: TONE.gunmetal })
  wing.add('paint', turned([[-5.4, 15], [-5, 17], [5, 17], [5.4, 15]], 22).rotateX(Math.PI / 2).translate(122, 46, -27), { ...rust })

  addFeathers(wing, innerSkin, inner, 5, 34)
  addFeathers(wing, outerSkin, outer, 7, 52)
  return wing
}

const flat = (width: number, height: number): CrossSection => ({ x: 0, y: 0, width, top: height, bottom: height, edge: 1.05 })

function addFeathers(wing: Section, skin: Skin, length: number, count: number, reach: number): void {
  for (let i = 0; i < count; i++) {
    const share = (i + 0.6) / count
    const root = skin.at(share * length, 180)
    const size = reach * (1 - Math.abs(share - 0.45) * 0.7)
    const end = root.clone().add(new Vector3(0.3 + share * 0.24, -0.1, 1).normalize().multiplyScalar(size))
    const blade = limb(root.clone().lerp(end, -0.12), end, (z) => {
      const along = z / (size * 1.12)
      return flat(MathUtils.lerp(6.6, 1.2, along ** 2.4), MathUtils.lerp(1.5, 0.4, along))
    })
    const whole = size * 1.12
    wing.add('metal', coreOf(blade, 0.4, whole - 0.4, 0.3, 8, 14), { color: TONE.gunmetal })
    const plates = { ...HEAVY, lift: 0.3, depth: 0.7, bevel: 0.16, gap: 0.12, cut: 0.8, step: 8 }
    clad(wing, blade, { rows: [whole * 0.1, whole * 0.6, whole * 0.97], columns: [14, 90, 166], style: plates, tone: (row) => (row === 1 ? bone : charcoal) })
  }
}

function buildStern(): Section {
  const stern = createSection()
  const skin = hull([[92, 15, 14, 14, 19], [104, 26, 23, 23, 16], [140, 28, 25, 25, 15], [170, 25, 23, 22, 14], [184, 20, 19, 18, 14]], 0.7)
  stern.add('metal', coreOf(skin, 93, 183, 1.6, 14, 32), { color: TONE.graphite })
  clad(stern, skin, {
    rows: [94, 106, 122, 138, 154, 170, 182],
    columns: [-56, -26, 6, 40, 74, 90],
    style: { ...HEAVY, lift: 1.3 },
    // The gaps on the sides belong to turrets, the ones around them to machinery.
    tone: (row, column) => {
      if ((row === 2 || row === 3) && column === 1) return null
      if (column === 4) return rust
      return (row * 3 + column * 2) % 7 === 5 ? null : (row + column) % 3 === 0 ? slate : charcoal
    },
    mirrored: true,
  })
  stern.add('paint', cutPlate(skin, [[108, 14], [112, 30], [160, 30], [166, 14]], { ...HEAVY, lift: 2.6, depth: 1.6 }), { ...bone, mirrored: true })

  // Fighters leave through the belly.
  clad(stern, skin, { rows: [96, 128], columns: [-124, -56], style: HEAVY, tone: () => charcoal })
  clad(stern, skin, { rows: [168, 182], columns: [-124, -56], style: HEAVY, tone: () => charcoal })
  stern.add('glow', block(24, 1, 36, 0.3).translate(0, -7.6, 148), { color: EMBER })
  const lips = [new Vector3(15, -11, 129), new Vector3(15, -11, 167)] as const
  stern.add('metal', beam(...lips, 3, 4), { color: TONE.steel, mirrored: true })

  for (const nozzle of BONEBREAKER_NOZZLES) addNozzle(stern, nozzle, BONEBREAKER_NOZZLE_RADIUS)
  stern.add('metal', hoop(27, 1.6, 0).scale(1, 0.92, 1).translate(0, 15, 122), { color: TONE.steel })
  // The base of the generator on top
  stern.add('metal', turned([[-4, 10], [-3, 14], [5, 11], [6, 8]], 20).rotateX(-Math.PI / 2).translate(0, 40, 128), { color: TONE.gunmetal })
  stern.add('glow', windowsOn(skin, evenly(110, 172, 9).map((z): Spot => [z, -28]), [2.6, 0.9, 4.4]), { color: EMBER, mirrored: true })
  return stern
}
