import { type BufferGeometry, Color, type Vector3 } from 'three'
import type { Assembly } from '../kit/assembly.ts'
import { loft, type Rib } from '../kit/loft.ts'
import { patch } from '../kit/outline.ts'
import { block, turned } from '../kit/parts.ts'
import { cutPlate, type PlateStyle } from '../kit/plate.ts'
import type { Spot } from '../kit/skin.ts'
import { TONE } from '../kit/tones.ts'
import { consoleSkin, DIALS, onConsole, WRAP } from './shape.ts'

/** What a bridge is made of. `soft` never shines into the eyes of the captain. */
export type BridgeLayer = 'soft' | 'paint' | 'metal' | 'works' | 'glow'
export type BridgeBox = Assembly<BridgeLayer>

export interface ConsoleColors {
  padding: string
  /** The cord along the padding and the guards of important switches. */
  accent: string
}

/** Everything in front of the captain: a padded top, dials and switches. */
export function addConsole(bridge: BridgeBox, colors: ConsoleColors): void {
  addPadding(bridge, colors)
  addPanels(bridge)
  addSwitches(bridge, colors)
}

/** Carries a cross-section around the captain. */
const sweep = (section: (degrees: number) => Vector3[], steps = 40): BufferGeometry =>
  loft(Array.from({ length: steps }, (_, i) => section(((i / (steps - 1)) * 2 - 1) * WRAP)))

function addPadding(bridge: BridgeBox, { padding, accent }: ConsoleColors): void {
  const body = sweep((degrees) => [
    ...Array.from({ length: 13 }, (_, i) => consoleSkin.at(degrees, i / 12)),
    onConsole(degrees, 0.86, -0.75),
  ])
  bridge.add('soft', body, { color: padding })
  // A rolled edge between the soft top and the panels
  bridge.add('soft', sweep((degrees) => cordAcross(degrees, 0.45, 0.011)), { color: padding })
  bridge.add('soft', sweep((degrees) => cordAcross(degrees, 0.125, 0.0045)), { color: accent })
}

/** Section of a cord lying on the console. */
function cordAcross(degrees: number, down: number, radius: number): Rib {
  const { point, normal, alongV } = consoleSkin.frame(degrees, down)
  const across = alongV.normalize()
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 6) * Math.PI * 2
    return point.clone().addScaledVector(across, Math.cos(angle) * radius).addScaledVector(normal, Math.sin(angle) * radius)
  })
}

const panel = (outline: Spot[], style: Partial<PlateStyle> = {}): BufferGeometry =>
  cutPlate(consoleSkin, outline, { lift: 0.006, depth: 0.012, gap: 0.0016, bevel: 0.0022, cut: 0.008, worn: 0.009, step: 0.05, ...style })

function addPanels(bridge: BridgeBox): void {
  bridge.add('metal', panel(patch(-9.4, 9.4, 0.5, 0.76)), { color: TONE.graphite })
  bridge.add('metal', [panel(patch(22.6, 41.4, 0.5, 0.76)), panel(patch(61.6, 71, 0.5, 0.76))], { color: TONE.graphite, mirrored: true })
  bridge.add('metal', [panel(patch(9.8, 22.2, 0.5, 0.76)), panel(patch(41.8, 61.2, 0.5, 0.76))], { color: TONE.gunmetal, mirrored: true })
  for (const { position, turn, size } of DIALS) {
    const radius = size / 2
    const bezel = turned([[-0.01, radius * 0.98], [0.006, radius * 0.98], [0.009, radius * 1.04], [0.009, radius * 1.13], [0.004, radius * 1.2], [-0.01, radius * 1.2]], 32)
    bridge.add('metal', bezel.rotateX(turn.x).rotateY(turn.y).translate(position.x, position.y, position.z), { color: TONE.steel })
  }
}

/** Toggles with a lamp above each, and knobs further out. */
function addSwitches(bridge: BridgeBox, { accent }: ConsoleColors): void {
  const lever = turned([[0, 0.0032], [0.014, 0.0026], [0.019, 0.0038], [0.022, 0.0026]], 8).rotateX(-0.35)
  const collar = turned([[-0.003, 0.0062], [0.002, 0.0062], [0.003, 0.0048]], 8)
  const lamp = turned([[-0.002, 0.0026], [0.0015, 0.0026], [0.002, 0.0016]], 8)
  for (const degrees of [12.4, 16, 19.6]) {
    for (const down of [0.6, 0.7]) {
      bridge.add('metal', [mount(collar, degrees, down), mount(lever, degrees, down)], { color: TONE.steel, mirrored: true })
    }
    bridge.add('glow', mount(lamp, degrees, 0.545), { color: new Color().setScalar(degrees === 16 ? 0.12 : 0.8), mirrored: true })
  }
  const knob = turned([[-0.004, 0.013], [0.002, 0.013], [0.003, 0.0105], [0.016, 0.0095], [0.018, 0.0075]], 14)
  for (const degrees of [46, 51.5]) bridge.add('metal', mount(knob, degrees, 0.635), { color: TONE.gunmetal, mirrored: true })
  bridge.add('soft', mount(block(0.03, 0.034, 0.012, 0.004), 57, 0.63), { color: accent, mirrored: true })
}

/** Turns a small part so that it stands on the console, then puts it there. */
function mount(part: BufferGeometry, degrees: number, down: number): BufferGeometry {
  const { point, normal } = consoleSkin.frame(degrees, down)
  point.addScaledVector(normal, 0.007)
  return part.clone().lookAt(normal).translate(point.x, point.y, point.z)
}
