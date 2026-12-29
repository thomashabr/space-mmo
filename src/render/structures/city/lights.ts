import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector3 } from 'three'
import { DOCK, TIERS } from '../../../sim/landmarks/city.ts'
import { OUTPUT } from '../../glsl.ts'
import { createDice } from '../../ships/kit/dice.ts'

// Thousands of ships on their way through the city, lamps on all of its tips and the lights
// that lead into the dock. All of it is one drawing, and the graphics card moves it.

const KIND = { orbit: 0, stream: 1, lamp: 2, guide: 3 } as const

const HEADLIGHTS = [new Color('#fff1d6'), new Color('#ffd9a0'), new Color('#bfe0ff')]
const TAIL = new Color('#ff5a36')
const LAMP = new Color('#ff3b2a')
const GUIDE = new Color('#a8dcff')

interface Light {
  /** Orbits: angle, radius, height. Everything else: a position. */
  place: [number, number, number]
  /** Orbits: turns per second. Streams: where they lead to. */
  way: [number, number, number]
  color: Color
  size: number
  beat: number
  kind: number
}

/** Lanes above and below the streets, both ways. */
function traffic(count: number, dice: () => number): Light[] {
  return Array.from({ length: count }, () => {
    const { radius, height, width } = TIERS[Math.floor(dice() ** 0.8 * TIERS.length)]
    const level = Math.floor(dice() * 4)
    const isForward = level % 2 === 0
    const reach = radius + (isForward ? 1 : -1) * (width * 0.62 + 40 + Math.floor(dice() * 3) * 34)
    return {
      place: [dice() * Math.PI * 2, reach, height + [-150, 60, 190, 330][level] + dice() * 12],
      way: [((isForward ? 1 : -1) * (46 + dice() * 34)) / reach, 0, 0],
      color: isForward ? HEADLIGHTS[Math.floor(dice() * HEADLIGHTS.length)] : TAIL,
      size: 5 + dice() * 5,
      beat: dice(),
      kind: KIND.orbit,
    }
  })
}

/** Lines of ships that come from far away and leave again. */
function arrivals(count: number, dice: () => number): Light[] {
  const lanes = Array.from({ length: 9 }, (_, i) => {
    const angle = i * 0.74 + 0.5
    const far = new Vector3(Math.cos(angle) * 15000, (dice() - 0.4) * 5200, Math.sin(angle) * 15000)
    const tier = TIERS[i % TIERS.length]
    return { far, near: new Vector3(Math.cos(angle + 0.25) * (tier.radius + 330), tier.height + 170, Math.sin(angle + 0.25) * (tier.radius + 330)) }
  })
  return Array.from({ length: count }, (_, i) => {
    const { far, near } = lanes[i % lanes.length]
    const isLeaving = i % 2 === 0
    const [from, to] = isLeaving ? [near, far] : [far, near]
    const aside = isLeaving ? 46 : -46
    return {
      place: [from.x + (dice() - 0.5) * 24, from.y + aside, from.z],
      way: [to.x + (dice() - 0.5) * 24, to.y + aside, to.z],
      color: isLeaving ? TAIL : HEADLIGHTS[i % 3],
      size: 7 + dice() * 6,
      beat: dice(),
      kind: KIND.stream,
    }
  })
}

const lamps = (tips: readonly Vector3[], dice: () => number): Light[] =>
  tips.map((tip) => ({ place: tip.toArray(), way: [0, 0, 0], color: LAMP, size: 20, beat: dice(), kind: KIND.lamp }))

/** They run towards the city, one after another. */
function guides(): Light[] {
  const steps = 34
  return Array.from({ length: steps * 4 }, (_, i): Light => {
    const share = Math.floor(i / 4) / steps
    const [side, level] = [i % 2 ? 1 : -1, i % 4 < 2 ? 1 : -1]
    return { place: [side * 112, DOCK.height + level * 26, DOCK.to - 900 + share * 3000], way: [0, 0, 0], color: GUIDE, size: 7, beat: 1 - share, kind: KIND.guide }
  })
}

export function createCityLights(tips: readonly Vector3[], density: number): Points<BufferGeometry, ShaderMaterial> {
  const dice = createDice(815)
  const lights = [...traffic(Math.round(5200 * density), dice), ...arrivals(Math.round(1500 * density), dice), ...lamps(tips, dice), ...guides()]
  const attribute = (size: number, values: (light: Light) => number[]) => new BufferAttribute(new Float32Array(lights.flatMap(values)), size)
  const shape = new BufferGeometry()
  shape.setAttribute('position', attribute(3, ({ place }) => place))
  shape.setAttribute('aWay', attribute(3, ({ way }) => way))
  shape.setAttribute('aColor', attribute(3, ({ color }) => color.toArray()))
  shape.setAttribute('aLook', attribute(3, ({ size, beat, kind }) => [size, beat, kind]))
  const material = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixels: { value: 1000 } },
    vertexShader: /* glsl */ `
      attribute vec3 aWay;
      attribute vec3 aColor;
      attribute vec3 aLook;
      uniform float uTime;
      uniform float uPixels;
      varying vec3 vColor;
      void main() {
        vec3 spot = position;
        float power = 1.0;
        if (aLook.z < 0.5) {
          float angle = position.x + aWay.x * uTime;
          spot = vec3(cos(angle) * position.y, position.z, sin(angle) * position.y);
        } else if (aLook.z < 1.5) {
          float share = fract(aLook.y + uTime * 0.011);
          spot = mix(position, aWay, share);
          power = smoothstep(0.0, 0.06, share) * smoothstep(1.0, 0.94, share);
        } else if (aLook.z < 2.5) {
          power = pow(max(0.0, sin((uTime * 0.32 + aLook.y) * 6.2831853)), 6.0) * 1.6;
        } else {
          power = 0.25 + 2.4 * pow(fract(aLook.y + uTime * 0.55), 7.0);
        }
        vec4 seen = modelViewMatrix * vec4(spot, 1.0);
        gl_Position = projectionMatrix * seen;
        float size = aLook.x * uPixels / max(1.0, -seen.z);
        // Whatever is smaller than a pixel gets darker instead, otherwise it would flicker.
        gl_PointSize = clamp(size * 3.0, 1.8, 56.0);
        vColor = aColor * power * min(1.0, pow(size * 3.0 / 1.8, 0.8)) * 2.6;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float away = length(gl_PointCoord - 0.5) * 2.0;
        float light = exp(-away * away * 16.0) * 1.6 + exp(-away * 5.0) * 0.12 - 0.002;
        if (light <= 0.0) discard;
        gl_FragColor = vec4(vColor * light, 1.0);
        ${OUTPUT}
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  })
  const points = new Points(shape, material)
  points.frustumCulled = false
  return points
}
