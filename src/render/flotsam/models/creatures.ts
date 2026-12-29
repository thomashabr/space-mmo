import { type BufferGeometry, MathUtils, type MeshStandardMaterial, TorusGeometry, Vector3 } from 'three'
import { createDice } from '../../ships/kit/dice.ts'
import { curve } from '../../ships/kit/skin.ts'
import { type Corner, fitted, marked, net, sewn, stitch } from '../sheets.ts'
import { createSurface } from '../surface.ts'

// Whatever lives between the stars has never met anybody it would have to fear. Light is
// all they talk with, and it is always a cool one.

const TURN = Math.PI * 2
const around = (radius: number, height: number, turn: number): Vector3 => new Vector3(Math.cos(turn * TURN) * radius, height, Math.sin(turn * TURN) * radius)

const BELL = 0
const ORGAN = 1
const ARM = 2
const THREAD = 3

/** Radius and height of the bell from its crown to its rim, outside and inside. */
const OUTSIDE = curve([[0, 0, 0.95], [0.12, 0.15, 0.935], [0.26, 0.3, 0.88], [0.42, 0.43, 0.78], [0.6, 0.52, 0.63], [0.78, 0.565, 0.47], [0.92, 0.55, 0.35], [1, 0.5, 0.3]])
const INSIDE = curve([[0, 0, 0.72], [0.3, 0.2, 0.69], [0.6, 0.37, 0.58], [0.85, 0.45, 0.42], [1, 0.47, 0.32]])

/** A bell that swims without any hurry. `detail` is 1 for the closest look. */
export function shapeJelly(detail: number): BufferGeometry {
  const dice = createDice(7)
  const rows = Math.round(6 + detail * 9)
  const columns = Math.round(16 + detail * 32)
  const bell = (outline: typeof OUTSIDE, luck: number) =>
    sewn(
      net(rows, columns, (along, turn) => {
        const [radius, height] = outline(along)
        // The rim is a row of lobes.
        const lobes = Math.abs(Math.cos(turn * TURN * 8)) * along ** 7
        return { place: around(radius * (1 + lobes * 0.05), height - lobes * 0.035, turn), sheet: [BELL, along, turn, luck] }
      }),
      rows,
      columns,
    )
  const organs = Array.from({ length: 4 }, (_, i) => {
    const turn = (i + 0.5) / 4
    const { x, z } = around(0.19, 0, turn)
    const loop = new TorusGeometry(0.105, 0.03, detail ? 7 : 4, detail ? 18 : 8, 4.7).rotateX(Math.PI / 2).rotateY(-turn * TURN + 0.8).translate(x, 0.655, z)
    return marked(loop, () => [ORGAN, 0, turn, i / 4])
  })
  const armRows = Math.round(8 + detail * 18)
  const arms = Array.from({ length: 4 }, (_, i) => {
    const turn = i / 4
    const out = around(1, 0, turn)
    const aside = around(1, 0, turn + 0.25)
    return net(armRows, 2, (along, across): Corner => {
      const width = MathUtils.lerp(0.13, 0.03, along) * (0.8 + 0.5 * Math.sin(along * 34 + i))
      const frill = Math.sin(along * 26 + across * 5 + i * 2) * 0.035
      const place = out.clone().multiplyScalar(0.07 + along * 0.05 + frill).addScaledVector(aside, (across - 0.5) * width)
      return { place: place.setY(MathUtils.lerp(0.62, -0.6, along)), sheet: [ARM, along, turn, across] }
    })
  })
  const count = detail ? 24 : 8
  const threads = Array.from({ length: count }, (_, i) => {
    const turn = (i + dice() * 0.5) / count
    const luck = dice()
    const tip = MathUtils.lerp(-0.98, -0.35, luck ** 1.5)
    const sides = detail ? 3 : 1
    const width = detail ? 0.0075 : 0.016
    return net(detail ? 14 : 7, sides, (along, side): Corner => {
      const root = around(0.5 - along * 0.13, MathUtils.lerp(0.31, tip, along), turn)
      const slim = width * (1 - along * 0.75)
      return { place: root.add(sides === 1 ? around((side - 0.5) * 2 * slim, 0, turn + 0.25) : around(slim, 0, side)), sheet: [THREAD, along, turn, luck] }
    })
  })
  return stitch([bell(OUTSIDE, 0), bell(INSIDE, 1), ...organs, ...arms, ...threads])
}

/** Closes in a moment and takes its time to open again. */
const PULSE = /* glsl */ `
float beatOf(float phase) {
  float beat = fract(phase);
  return smoothstep(0.0, 0.2, beat) * (1.0 - smoothstep(0.2, 0.92, beat));
}
`

export const createJellySurface = (): MeshStandardMaterial =>
  createSurface(
    {
      name: 'jelly',
      tools: PULSE,
      motion: /* glsl */ `
        float phase = uTime * mix(0.16, 0.26, aLife.y) + aLife.x * 17.0;
        float along = aSheet.y;
        if (aSheet.x < 1.5) {
          float squeeze = beatOf(phase);
          float reach = aSheet.x < 0.5 ? along : 0.3;
          place.xz *= 1.0 - 0.27 * squeeze * pow(reach, 1.4);
          place.y += squeeze * mix(0.05, -0.07, reach);
        } else {
          // Everything that hangs down follows a moment later.
          float squeeze = beatOf(phase - along * 0.34);
          float hold = aSheet.x < 2.5 ? 0.12 : 0.27;
          place.xz *= 1.0 - hold * squeeze * (1.0 - along * 0.6);
          place.y += squeeze * 0.05;
          float sway = along * along * (aSheet.x < 2.5 ? 0.09 : 0.15);
          place.x += sin(phase * 3.1 - along * 4.2 + aSheet.z * 6.28) * sway;
          place.z += cos(phase * 2.7 - along * 3.6 + aSheet.w * 6.28) * sway;
        }`,
      skin: /* glsl */ `
        float along = vSheet.y;
        float soft = edge * edge;
        // A thought that runs over the skin every now and then.
        float thought = smoothstep(0.75, 1.0, sin(along * 7.0 - uTime * 1.7 + vLife.x * 40.0));
        rough = 0.24;
        if (vSheet.x < 0.5) {
          float canals = pow(abs(cos(vSheet.z * 50.265)), 40.0) * smoothstep(0.12, 0.4, along);
          float seam = smoothstep(0.86, 0.97, along);
          float veil = vSheet.w < 0.5 ? 1.0 : 0.45;
          alpha = (0.09 + 0.66 * soft + canals * 0.3 + seam * 0.4) * veil;
          tone = mix(tint, vec3(1.0), 0.25) * 0.55;
          glow = tint * (0.05 + soft * 0.36 + canals * (0.3 + thought * 0.9) + seam * (0.5 + thought * 1.4)) * veil;
        } else if (vSheet.x < 1.5) {
          alpha = mix(0.4, 0.85, soft);
          tone = tint * 0.5;
          glow = mix(tint, vec3(1.0), 0.2) * (0.2 + 0.4 * soft + 0.5 * thought);
        } else if (vSheet.x < 2.5) {
          float frill = abs(vSheet.w - 0.5) * 2.0;
          alpha = mix(0.75, 0.2, along) * mix(0.5, 1.0, frill);
          tone = mix(tint, vec3(1.0), 0.5) * 0.6;
          glow = tint * (0.12 + 0.35 * frill * frill) * (1.0 - along * 0.5);
        } else {
          float beads = smoothstep(0.55, 1.0, sin(along * 70.0 + vSheet.w * 30.0));
          alpha = mix(0.75, 0.25, along);
          tone = tint * 0.6;
          glow = mix(tint, vec3(1.0), beads * 0.4) * (0.22 + beads * (0.5 + thought));
        }`,
    },
    { transparent: true, depthWrite: false },
  )

/** Share of the half span on which the front and the rear of a wing lie, and how thick it is there. */
const WING = curve([[0, -0.5, 0.42, 0.105], [0.12, -0.47, 0.44, 0.1], [0.3, -0.33, 0.4, 0.07], [0.52, -0.12, 0.33, 0.042], [0.75, 0.12, 0.33, 0.02], [0.92, 0.29, 0.37, 0.008], [1, 0.4, 0.41, 0.001]])

const TOP = 0
const BELLY = 1
const TAIL = 2

/** A ray with wings as wide as a house is high. Flies towards -Z. */
export function shapeManta(detail: number): BufferGeometry {
  const columns = Math.round(14 + detail * 26)
  const rows = Math.round(5 + detail * 7)
  const sheet = (side: 1 | -1) =>
    net(rows, columns, (along, across): Corner => {
      const span = across * 2 - 1
      const [front, rear, height] = WING(Math.abs(span))
      const chord = side === 1 ? along : 1 - along
      // Rounded in front, sharp behind.
      const profile = Math.sqrt(chord) * (1 - chord) * 2.6
      const y = height * profile * (side === 1 ? 1 : -0.55)
      return { place: new Vector3(span, y, MathUtils.lerp(front, rear, chord)), sheet: [side === 1 ? TOP : BELLY, chord, span, 0] }
    })
  const horns = [-1, 1].map((side) =>
    net(detail ? 7 : 3, detail ? 6 : 3, (along, turn): Corner => {
      // Rolled up like a leaf, and bent towards the mouth.
      const slim = 0.03 * (1 - along ** 2 * 0.8)
      const root = new Vector3(side * (0.15 - along ** 2 * 0.06), -0.012 - along * 0.035, -0.4 - along * 0.17)
      const place = root.add(new Vector3(Math.cos(turn * TURN) * slim * 0.42, Math.sin(turn * TURN) * slim, 0))
      return { place, sheet: [TOP, 0.16, side * 0.12, 1] }
    }),
  )
  const tail = net(detail ? 16 : 6, detail ? 5 : 3, (along, turn): Corner => {
    const slim = 0.022 * (1 - along * 0.86)
    return { place: new Vector3(Math.cos(turn * TURN) * slim, 0.012 - Math.sin(turn * TURN) * slim, 0.38 + along * 0.56), sheet: [TAIL, along, 0, 1] }
  })
  return fitted(stitch([sheet(1), sheet(-1), ...horns, tail]))
}

export const createMantaSurface = (): MeshStandardMaterial =>
  createSurface({
    name: 'manta',
    motion: /* glsl */ `
      float stroke = uTime * 1.15 + aLife.x * 31.0 + aLife.y * 1.6;
      float span = place.x;
      float far = abs(span);
      float wave = stroke - far * 1.7 - place.z * 0.6;
      float lift = pow(far, 1.6) * 0.42;
      place.y += sin(wave) * lift;
      place.x *= 1.0 - 0.1 * far * far * abs(sin(wave));
      float lean = (cos(wave) * -1.7 * lift + sin(wave) * 0.67 * pow(far + 0.001, 0.6)) * sign(span);
      facing = normalize(facing - vec3(lean * facing.y, 0.0, 0.0));
      if (aSheet.x > 1.5) {
        place.x += sin(stroke * 0.8 - aSheet.y * 3.0) * 0.07 * aSheet.y;
        place.y += sin(stroke - aSheet.y * 2.4) * 0.05 * aSheet.y;
      }`,
    skin: /* glsl */ `
      float far = abs(vSheet.z);
      float chord = vSheet.y;
      rough = 0.36;
      if (vSheet.x < 0.5) {
        // Ink above, with lamps that wander outwards.
        float bands = smoothstep(0.35, 0.9, sin(far * 21.0 - chord * 5.0));
        float spots = smoothstep(0.62, 0.95, sin(far * 74.0) * sin(chord * 33.0 + far * 12.0)) * (1.0 - smoothstep(0.8, 1.0, far));
        float run = pow(0.5 + 0.5 * sin(uTime * 1.4 - far * 6.0 + vLife.x * 20.0), 3.0);
        float rimLine = 1.0 - smoothstep(0.0, 0.05, chord);
        tone = mix(vec3(0.012, 0.02, 0.035), tint * 0.16, bands * 0.6 + edge * 0.3);
        glow = tint * (spots * (0.3 + 1.5 * run) + rimLine * (0.16 + 0.5 * run) * (1.0 - vSheet.w) + edge * edge * 0.05);
      } else if (vSheet.x < 1.5) {
        float gills = smoothstep(0.7, 1.0, sin(chord * 46.0)) * step(0.09, far) * step(far, 0.2) * step(0.25, chord) * step(chord, 0.55);
        tone = mix(vec3(0.62, 0.68, 0.72), tint * 0.5 + 0.2, far) * (1.0 - gills * 0.7);
        glow = tint * 0.03;
      } else {
        tone = vec3(0.02, 0.03, 0.05);
        glow = tint * smoothstep(0.86, 1.0, chord) * 1.4;
      }`,
  })
