import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial } from 'three'
import type { SystemLook } from '../../content/looks.ts'
import { random, randomBetween } from '../../sim/random.ts'
import { OUTPUT } from '../glsl.ts'

type BeltLook = NonNullable<SystemLook['belt']>

/** The whole belt around the star. From far away its rocks only add up to a faint line of light. */
export function createAsteroidBelt({ from, to, height, color }: BeltLook, count: number): Points<BufferGeometry, ShaderMaterial> {
  const dice = { randomState: 303 }
  const positions = new Float32Array(count * 3)
  const lights = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const angle = random(dice) * Math.PI * 2
    // Several dice make the middle of the belt the densest.
    const radius = from + ((random(dice) + random(dice)) / 2) * (to - from)
    const above = height + (random(dice) + random(dice) + random(dice) - 1.5) * 120
    positions.set([Math.cos(angle) * radius, above, Math.sin(angle) * radius], i * 3)
    lights[i] = randomBetween(dice, 0.1, 0.5) ** 2.6
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('aLight', new BufferAttribute(lights, 1))
  const material = new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color) } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aLight;
      varying float vLight;
      void main() {
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        // Rocks close by belong to the field around the ship.
        vLight = aLight * smoothstep(60.0, 500.0, length(seen.xyz));
        gl_Position = projectionMatrix * seen;
        gl_PointSize = 2.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vLight;
      void main() {
        gl_FragColor = vec4(uColor * vLight, 1.0);
        ${OUTPUT}
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = -7
  return points
}
