import { Vector3 } from 'three'
import { clad, evenly, windowsOn } from '../ships/kit/cladding.ts'
import { coreOf } from '../ships/kit/loft.ts'
import { patch } from '../ships/kit/outline.ts'
import { beam, block, pipe, turned } from '../ships/kit/parts.ts'
import { cutPlate } from '../ships/kit/plate.ts'
import { bodySkin, curve, type Spot } from '../ships/kit/skin.ts'
import { EMBER, TONE } from '../ships/kit/tones.ts'
import { PIRATE_PAINT } from '../ships/pirate-paint.ts'
import { addNozzle, addTruss, hoop } from './parts.ts'
import { createSection, HEAVY, type Section } from './structure.ts'

// The freighter of the pirates: a bridge in front, stolen tanks on a girder and
// engines at the back. A marabou is a stork that lives on what others left behind.

const { bone, rust, slate, charcoal } = PIRATE_PAINT
const PLATES = { ...HEAVY, lift: 0.7, depth: 1.5, gap: 0.2, bevel: 0.22, cut: 1.6, worn: 1, step: 6 }

export const MARABOU_NOZZLES = [new Vector3(10.5, 2, 121), new Vector3(-10.5, 2, 121)]
export const MARABOU_NOZZLE_RADIUS = 7.6

export const buildMarabou = (): Section[] => [buildBridge(), buildHold(), buildEngines()]

const bridgeRows = curve([[-139, 2, 1.6, 2, 0], [-128, 8, 6, 8, 2], [-112, 13, 11, 12, 4], [-92, 15, 15, 14, 6], [-80, 11, 11, 11, 4]])
const bridgeSkin = bodySkin((z) => {
  const [width, top, bottom, y] = bridgeRows(z)
  return { x: 0, y, width, top, bottom, edge: 0.8 }
})

function buildBridge(): Section {
  const bridge = createSection()
  bridge.add('metal', coreOf(bridgeSkin, -137, -81, 0.9, 14, 26), { color: TONE.graphite })
  clad(bridge, bridgeSkin, {
    rows: [-136, -124, -112, -100, -90, -81],
    columns: [-90, -48, -6, 22],
    style: PLATES,
    tone: (row, column) => (column === 1 && row === 3 ? rust : row === 0 ? bone : (row + column) % 2 ? slate : charcoal),
    mirrored: true,
  })
  clad(bridge, bridgeSkin, { rows: [-136, -122, -106, -92, -81], columns: [42, 90], style: PLATES, tone: (row) => (row === 0 ? bone : slate), mirrored: true })
  // A band of windows runs around the whole bridge.
  bridge.add('glow', cutPlate(bridgeSkin, patch(-133, -86, 25, 39), { ...PLATES, lift: -0.2, depth: 0.5, cut: 0 }), { mirrored: true })
  bridge.add('metal', evenly(-130, -88, 9).map((z) => cutPlate(bridgeSkin, patch(z, z + 1.1, 22, 42), { ...PLATES, lift: 0.35, depth: 0.8, cut: 0, gap: 0 })), {
    color: TONE.gunmetal,
    mirrored: true,
  })
  for (const [x, height] of [[5, 14], [8, 9]] as const) {
    bridge.add('metal', beam(new Vector3(x, 14, -98), new Vector3(x * 1.4, 18 + height, -94), 0.6, 0.6), { color: TONE.steel, mirrored: true })
  }
  bridge.add('metal', turned([[-3, 7], [-2, 11], [3, 10], [4, 7]], 18).rotateX(-Math.PI / 2).translate(0, 17, -88), { color: TONE.gunmetal })
  return bridge
}

/** Three tanks on each side, no two from the same owner. */
function buildHold(): Section {
  const hold = createSection()
  addTruss(hold, -82, 50, 8, 11)
  hold.add('metal', pipe([new Vector3(0, 0, -82), new Vector3(0, 0, -20), new Vector3(0, 0, 50)], 2.4, 10), { color: TONE.copper })
  for (const x of [4.6, -4.6]) hold.add('metal', pipe([new Vector3(x, 5, -82), new Vector3(x, 5, 50)], 1, 8), { color: TONE.hose })

  const tankRows = curve([[-13, 7], [-11, 11.6], [-8, 13.4], [8, 13.4], [11, 11.6], [13, 7]])
  const tones = [[slate, charcoal, rust], [charcoal, bone, slate]]
  for (const [side, x] of [23, -23].entries()) {
    for (const [i, z] of [-39, -13, 13].entries()) {
      const skin = bodySkin((along) => {
        const [radius] = tankRows(along - z)
        return { x, y: -3, width: radius, top: radius, bottom: radius, edge: 1 }
      })
      const coat = tones[side][i]
      hold.add('metal', coreOf(skin, z - 12.8, z + 12.8, 0.5, 8, 22), { color: TONE.graphite })
      clad(hold, skin, {
        rows: [z - 12.4, z - 7.6, z, z + 7.6, z + 12.4],
        columns: evenly(-180, 180, 7),
        style: { ...PLATES, step: 5 },
        tone: (row, column) => ((column * 3 + row + i) % 9 === 0 ? null : row === 1 && column % 3 === 0 ? bone : coat),
      })
      hold.add('metal', [-9.4, 9.4].map((shift) => hoop(13.6, 0.9, z + shift).translate(x, -3, 0)), { color: TONE.steel })
      hold.add('metal', beam(new Vector3(Math.sign(x) * 7, 0, z), new Vector3(x * 0.62, -2, z), 4, 5), { color: TONE.gunmetal })
    }
  }
  // Decks for the turrets above and below the girder, and a rack for the fighters.
  hold.add('paint', block(18, 2.4, 20, 0.5).translate(0, 9.6, -12), { ...charcoal })
  hold.add('paint', block(18, 2.4, 20, 0.5).translate(0, -10.4, 8), { ...charcoal })
  hold.add('metal', beam(new Vector3(7, -8, 30), new Vector3(9, -18, 46), 1.6, 1.6), { color: TONE.steel, mirrored: true })
  hold.add('glow', block(11, 0.6, 18, 0.2).translate(0, -9.4, 38), { color: EMBER })
  return hold
}

function buildEngines(): Section {
  const engines = createSection()
  const rows = curve([[48, 10, 10, 10], [58, 18, 17, 16], [84, 21, 20, 18], [108, 20, 19, 18], [120, 17, 15, 15]])
  const skin = bodySkin((z) => {
    const [width, top, bottom] = rows(z)
    return { x: 0, y: 2, width, top, bottom, edge: 0.66 }
  })
  engines.add('metal', coreOf(skin, 49, 119, 1, 12, 30), { color: TONE.graphite })
  clad(engines, skin, {
    rows: [50, 60, 72, 84, 96, 108, 118],
    columns: [-54, -20, 14, 48, 72],
    style: PLATES,
    tone: (row, column) => ((row * 2 + column * 5) % 9 === 3 ? null : column === 2 && row > 0 && row < 4 ? rust : (row + column) % 3 ? charcoal : slate),
    mirrored: true,
  })
  clad(engines, skin, { rows: [50, 66, 78], columns: [72, 108], style: PLATES, tone: () => slate })
  for (const nozzle of MARABOU_NOZZLES) addNozzle(engines, nozzle, MARABOU_NOZZLE_RADIUS)

  // The generator stands on a drum, the heart hangs in a cradle underneath.
  engines.add('metal', turned([[-6, 10], [-4, 14], [5, 11], [7, 8]], 20).rotateX(-Math.PI / 2).translate(0, 22, 92), { color: TONE.gunmetal })
  for (const z of [72, 100]) {
    engines.add('metal', beam(new Vector3(15, -9, z), new Vector3(19, -30, z), 2.4, 3), { color: TONE.gunmetal, mirrored: true })
    engines.add('metal', beam(new Vector3(19, -30, z), new Vector3(7, -45, z), 2, 2.6), { color: TONE.steel, mirrored: true })
  }
  engines.add('metal', beam(new Vector3(19, -30, 71), new Vector3(19, -30, 101), 2, 2), { color: TONE.steel, mirrored: true })
  engines.add('glow', windowsOn(skin, evenly(56, 112, 7).map((z): Spot => [z, -22]), [2, 0.7, 2.6]), { color: EMBER, mirrored: true })
  return engines
}
