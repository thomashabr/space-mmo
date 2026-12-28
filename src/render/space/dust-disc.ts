import { Color, DoubleSide, Mesh, RingGeometry, ShaderMaterial, Vector3, Vector4 } from 'three'
import type { SystemLook } from '../../content/looks.ts'
import { NOISE, OUTPUT } from '../glsl.ts'

type DiscLook = NonNullable<SystemLook['belt']>

/** Points across the disc. Planets of a young star still move in the plane they were born in. */
const AXIS = new Vector3(0.06, 1, -0.04).normalize()

/**
 * Dust and gas around a young star. Planets have swept lanes into it, `lanes`
 * are their distances from the star.
 */
export function createDustDisc({ from, to, color }: DiscLook, lanes: readonly number[]): Mesh<RingGeometry, ShaderMaterial> {
  const gaps = new Vector4()
  for (const [i, lane] of lanes.slice(0, 4).entries()) gaps.setComponent(i, lane)
  const material = new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(color) },
      uReach: { value: [from, to] },
      uGaps: { value: gaps },
      uAxis: { value: AXIS },
    },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vWorld, vFromStar;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vFromStar = mat3(modelMatrix) * position;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uAxis;
      uniform vec4 uGaps;
      uniform float uReach[2];
      varying vec3 vWorld, vFromStar;
      ${NOISE}
      void main() {
        float r = length(vFromStar);
        vec3 out1 = vFromStar / r;
        float range = length(vWorld);
        vec3 ray = vWorld / range;

        float density = smoothstep(uReach[0], uReach[0] * 1.6, r) * (1.0 - smoothstep(uReach[1] * 0.55, uReach[1], r));
        for (int i = 0; i < 4; i++) {
          if (uGaps[i] > 0.0) density *= 1.0 - 0.92 * exp(-pow((r - uGaps[i]) / (uGaps[i] * 0.075), 2.0));
        }
        // Everything orbits, so clouds are drawn out into threads.
        float wide = noise(vec3(out1.xz * 1.7, r / 240.0));
        float threads = noise(vec3(out1.xz * 5.0, r / 62.0)) + noise(vec3(out1.xz * 13.0, r / 19.0)) * 0.6;
        vec3 p = vFromStar + wide * 90.0;
        float close = 1.0 - smoothstep(300.0, 1900.0, range);
        float clumps = noise(p / 74.0) + noise(p / 23.0) * 0.7 * close + noise(p / 7.0) * 0.5 * close * close;
        density *= clamp(0.62 + wide * 0.9 + threads * 0.55 + clumps * 0.5, 0.0, 2.0);

        // Looking along the disc means looking through more of it.
        float slant = max(abs(dot(ray, uAxis)), 0.035);
        float cover = 1.0 - exp(-density * 0.19 / slant);
        float light = pow(760.0 / r, 1.25);
        // Fine dust sends most light onwards, so it blazes in front of the star.
        float onwards = pow(max(dot(ray, -out1), 0.0), 7.0);
        vec3 color = mix(uColor, vec3(1.0, 0.74, 0.5), smoothstep(1500.0, 420.0, r)) * light * (0.34 + onwards * 1.5);
        gl_FragColor = vec4(color, cover * smoothstep(4.0, 90.0, range));
        ${OUTPUT}
      }`,
  })
  const geometry = new RingGeometry(from, to, 256, 24).rotateX(-Math.PI / 2)
  const disc = new Mesh(geometry, material)
  disc.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), AXIS)
  disc.renderOrder = -6.5
  disc.frustumCulled = false
  return disc
}
