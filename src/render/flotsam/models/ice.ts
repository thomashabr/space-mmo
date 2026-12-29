import { type BufferGeometry, IcosahedronGeometry, MathUtils, type MeshStandardMaterial, Vector3 } from 'three'
import { noise } from '../../../sim/stones/noise.ts'
import { NOISE } from '../../glsl.ts'
import { block, turned } from '../../ships/kit/parts.ts'
import { fitted, marked, stitch } from '../sheets.ts'
import { createSurface } from '../surface.ts'

// Water that has never been an ocean.

/** No two flakes are the same, but only somebody who shoots would come close enough to tell. */
export const FLAKES = 3

/** Where the twigs of an arm sit, from the middle to the tip, and how long they are. */
const TWIGS: readonly (readonly (readonly [at: number, length: number])[])[] = [
  [[0.34, 0.3], [0.56, 0.27], [0.76, 0.15]],
  [[0.42, 0.36], [0.72, 0.2]],
  [[0.26, 0.17], [0.44, 0.31], [0.62, 0.2], [0.8, 0.11]],
]

export function shapeSnowflake(kind: number): BufferGeometry {
  const thick = 0.075
  const crystal = (width: number, length: number) => block(width, thick, length, width * 0.32, 0.45)
  const arm = [
    crystal(0.085, 0.95).translate(0, 0, 0.5),
    ...TWIGS[kind].flatMap(([at, length]) => [-1, 1].map((side) => crystal(0.062, length).translate(0, 0, length / 2).rotateY((side * Math.PI) / 3).translate(0, 0, at))),
  ]
  // A smaller star on top of the first one keeps it from looking like cut paper.
  const parts = Array.from({ length: 6 }, (_, i) => arm.map((part) => part.clone().rotateY((i * Math.PI) / 3))).flat()
  const heart = [turned([[-0.07, 0.1], [-0.05, 0.16 + kind * 0.03], [0.05, 0.16 + kind * 0.03], [0.07, 0.1]], 6).rotateX(Math.PI / 2)]
  return fitted(marked(stitch([...parts, ...heart]), (place) => [0, place.length(), kind, 0]))
}

/** Two snowballs that met very gently a very long time ago. */
export function shapeNucleus(detail: number): BufferGeometry {
  const ball = new IcosahedronGeometry(1, detail)
  const position = ball.getAttribute('position')
  const lobes = [
    { middle: new Vector3(-0.32, 0, 0.04), radius: 0.62 },
    { middle: new Vector3(0.5, 0.1, -0.05), radius: 0.46 },
  ]
  const way = new Vector3()
  for (let i = 0; i < position.count; i++) {
    way.fromBufferAttribute(position, i).normalize()
    // How far the ray leaves each of the balls, the larger one wins with a soft neck between them.
    const [a, b] = lobes.map(({ middle, radius }) => {
      const along = way.dot(middle)
      const inside = radius * radius - middle.lengthSq() + along * along
      return inside > 0 ? along + Math.sqrt(inside) : 0.2
    })
    const blend = MathUtils.clamp(0.5 + (a - b) / 0.24, 0, 1)
    const reach = MathUtils.lerp(b, a, blend) + 0.06 * blend * (1 - blend) * 4
    const rough = noise(way.x * 2.1 + 3, way.y * 2.1, way.z * 2.1) * 0.11 + noise(way.x * 5.3, way.y * 5.3 + 9, way.z * 5.3) * 0.05
    way.multiplyScalar(reach * (1 + rough))
    position.setXYZ(i, way.x, way.y, way.z)
  }
  ball.computeVertexNormals()
  return fitted(marked(stitch([ball]), (place) => [1, place.length(), 0, 0]))
}

export const createIceSurface = (): MeshStandardMaterial =>
  createSurface(
    {
      name: 'ice',
      tools: NOISE,
      skin: /* glsl */ `
        if (vSheet.x < 0.5) {
          float frost = 0.5 + 0.5 * noise(vSpot * 9.0 + vLife.y * 40.0);
          float glint = smoothstep(0.93, 1.0, sin(vSheet.y * 60.0 + uTime * 0.8 + vLife.x * 30.0));
          tone = mix(tint, vec3(1.0), 0.35) * mix(0.5, 0.95, frost);
          rough = mix(0.06, 0.4, frost);
          alpha = mix(0.62, 0.96, max(edge, frost * 0.6));
          glow = tint * (0.05 + 0.34 * edge * edge + 0.5 * glint * frost);
        } else {
          // Dust as black as soot, and clean ice wherever the star has burned through it.
          float broad = fbm(vSpot * 2.1 + vLife.y * 30.0, 3);
          float fine = fbm(vSpot * 8.5, 4);
          float fresh = smoothstep(-0.02, 0.13, broad + fine * 0.55);
          float vents = smoothstep(0.36, 0.5, noise(vSpot * 5.2 + 3.0)) * (0.7 + 0.3 * sin(uTime * 0.7 + vSpot.x * 9.0));
          tone = mix(vec3(0.075, 0.064, 0.058) * (1.0 + fine * 1.8), mix(vec3(0.42, 0.56, 0.68), vec3(0.86, 0.93, 0.98), smoothstep(-0.2, 0.3, fine)), fresh);
          rough = mix(0.95, 0.3, fresh);
          glow = tint * vents * 1.5 + tint * fresh * 0.04;
          bump = (fine * 2.6 + broad * 2.0) * (1.0 - fresh * 0.45);
        }`,
    },
    { transparent: true },
  )
