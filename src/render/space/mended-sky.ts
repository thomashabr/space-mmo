import { BufferAttribute, BufferGeometry, type Color, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three'
import { random, randomBetween } from '../../sim/random.ts'
import { noise } from '../../sim/stones/noise.ts'
import { NOISE, OUTPUT } from '../glsl.ts'
import type { Wonder } from './wonders.ts'

// Something hit the sky once and it broke like a plate. Somebody has mended it with gold.
// All lengths are angles, because the sky is equally far away from everywhere.

/** Where it was hit: ahead and above when pilots arrive at the broken planet. */
const BLOW = new Vector3(-0.84, 0.44, 0.33).normalize()
const RAYS = 10
const RAY_STEPS = 150
const STEPS = 24
/** Cracks around the blow that connect the long ones. */
const RINGS = [0.07, 0.15, 0.26, 0.41, 0.6, 0.84, 1.14]
const CHIP = 0.02
const WIDTH = { ray: 0.0021, ring: 0.0013, branch: 0.0012 }

/** One line of gold, from its thick end to the thin one. */
interface Crack {
  points: Vector3[]
  width: (share: number) => number
}

const SIDE = new Vector3().crossVectors(BLOW, new Vector3(0, 1, 0)).normalize()
const TOP = new Vector3().crossVectors(SIDE, BLOW)

/** A direction, given by its angle around the blow and the one away from it. */
const spot = (around: number, away: number): Vector3 =>
  BLOW.clone()
    .multiplyScalar(Math.cos(away))
    .addScaledVector(SIDE, Math.cos(around) * Math.sin(away))
    .addScaledVector(TOP, Math.sin(around) * Math.sin(away))

function breakSky(): Crack[] {
  const dice = { randomState: 1759 }
  const cracks: Crack[] = []
  const long = Array.from({ length: RAYS }, (_, i) => {
    const start = ((i + randomBetween(dice, -0.24, 0.24)) / RAYS) * Math.PI * 2
    const reach = randomBetween(dice, 1.1, 2.1)
    /** Cracks bend slowly and never run quite straight. */
    const at = (away: number) => spot(start + noise(away * 3.1, i * 7.3, 2) * 0.5 + noise(away * 11, i * 3.1, 8) * 0.06, away)
    return { reach, at }
  })
  for (const { reach, at } of long) {
    const points = Array.from({ length: RAY_STEPS + 1 }, (_, k) => at(CHIP * 0.6 + (reach - CHIP) * (k / RAY_STEPS) ** 1.5))
    cracks.push({ points, width: (share) => WIDTH.ray * (1 - share) ** 0.6 })
  }
  for (const ring of RINGS) {
    for (const [i, from] of long.entries()) {
      const to = long[(i + 1) % RAYS]
      const [a, b] = [ring * randomBetween(dice, 0.8, 1.2), ring * randomBetween(dice, 0.8, 1.2)]
      if (random(dice) > 0.8 || a > from.reach * 0.8 || b > to.reach * 0.8) continue
      const [start, end] = [from.at(a), to.at(b)]
      const bend = randomBetween(dice, -0.05, 0.12) * ring
      const points = Array.from({ length: STEPS + 1 }, (_, k) => {
        const share = k / STEPS
        const kink = (noise(share * 5, i * 3.7, ring * 40) * 0.09 + noise(share * 14, i * 9.1, ring * 40) * 0.02) * ring
        return start.clone().lerp(end, share).addScaledVector(BLOW, Math.sin(share * Math.PI) * (bend + kink)).normalize()
      })
      // Gold gathers where cracks meet.
      cracks.push({ points, width: (share) => WIDTH.ring * (1 + 0.9 * Math.abs(share * 2 - 1) ** 6) })
    }
  }
  for (const [i, { reach, at }] of long.entries()) {
    for (const side of [-1, 1]) {
      const from = randomBetween(dice, 0.35, 0.8) * reach
      const turn = side * randomBetween(dice, 0.25, 0.6)
      const length = randomBetween(dice, 0.2, 0.55)
      const start = at(from)
      const away = start.clone().sub(at(from - 0.02)).normalize().applyAxisAngle(start, turn)
      const points = Array.from({ length: STEPS + 1 }, (_, k) => {
        const share = k / STEPS
        const aside = new Vector3().crossVectors(start, away).multiplyScalar(noise(share * 4, i * 5.9, side * 3) * 0.12 * length)
        return start.clone().addScaledVector(away, Math.tan(share * length)).addScaledVector(aside, share).normalize()
      })
      cracks.push({ points, width: (share) => WIDTH.branch * (1 - share) ** 0.7 })
    }
  }
  return cracks
}

function pour(cracks: readonly Crack[]): BufferGeometry {
  const places: number[] = []
  /** Across the line from -1 to 1, along it, and a number of its own. */
  const lines: number[] = []
  const index: number[] = []
  const [along, across] = [new Vector3(), new Vector3()]
  for (const [n, { points, width }] of cracks.entries()) {
    let length = 0
    for (const [k, point] of points.entries()) {
      along.subVectors(points[Math.min(k + 1, points.length - 1)], points[Math.max(k - 1, 0)])
      across.crossVectors(point, along).normalize().multiplyScalar(width(k / (points.length - 1)))
      if (k > 0) length += point.distanceTo(points[k - 1])
      const first = places.length / 3
      places.push(...point.clone().add(across).toArray(), ...point.clone().sub(across).toArray())
      lines.push(1, length, n, -1, length, n)
      if (k > 0) index.push(first - 2, first - 1, first, first - 1, first + 1, first)
    }
  }
  // The splinter that was never found was replaced with gold as well.
  const middle = places.length / 3
  places.push(...BLOW.toArray())
  lines.push(0.5, 0, 99)
  for (let i = 0; i <= RAYS; i++) {
    const around = ((i % RAYS) / RAYS) * Math.PI * 2
    places.push(...spot(around, CHIP * (0.8 + 0.5 * noise((i % RAYS) * 2.3, 1, 4))).toArray())
    lines.push(0.5, around * 0.05, 99)
    if (i > 0) index.push(middle, middle + i, middle + i + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
  geometry.setAttribute('aLine', new BufferAttribute(new Float32Array(lines), 3))
  geometry.setIndex(index)
  return geometry
}

export class MendedSky implements Wonder {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>
  private readonly time = { value: 0 }
  private readonly strength = { value: 1 }

  constructor(gold: Color) {
    const material = new ShaderMaterial({
      uniforms: { uGold: { value: gold }, uTime: this.time, uStrength: this.strength },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aLine;
        varying vec3 vLine;
        void main() {
          vLine = aLine;
          // Behind everything else, no matter how far away that is.
          gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uGold;
        uniform float uTime, uStrength;
        varying vec3 vLine;
        ${NOISE}
        void main() {
          // Thick lacquer under thin leaf, so the lines are round and not evenly bright.
          float bead = sqrt(max(1.0 - vLine.x * vLine.x, 0.0));
          float leaf = 0.7 + 0.6 * noise(vec3(vLine.y * 60.0, vLine.x * 1.5, vLine.z * 9.0));
          // Light wanders along them now and then.
          float glint = pow(max(noise(vec3(vLine.y * 7.0 - uTime * 0.09, vLine.z * 5.0, uTime * 0.04)) * 1.7, 0.0), 3.0);
          vec3 color = uGold * (0.12 + 0.5 * bead * leaf + 1.8 * glint * bead);
          gl_FragColor = vec4(color, uStrength * smoothstep(0.0, 0.35, bead));
          ${OUTPUT}
        }`,
    })
    this.mesh = new Mesh(pour(breakSky()), material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -8
  }

  /** On the map nobody looks at the sky. */
  update(_viewer: Vector3, time: number, _size: number, lift: number): void {
    this.time.value = time
    this.strength.value = 1 - lift
    this.mesh.visible = lift < 1
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
