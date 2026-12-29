import { AdditiveBlending, BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { NOISE, OUTPUT } from '../glsl.ts'
import { HAZE, HAZE_FUNCTION } from '../haze.ts'
import { net } from './sheets.ts'
import { CLOCK } from './surface.ts'

const COMA = 0
const DUST = 1
const ION = 2

/** Lengths of the tails, measured by the size of the comet. */
const LENGTHS = { dust: 27, ion: 38 } as const
/** How far the dust stays behind on its way around the star, as a share of its length. */
const BEND = 0.32
/** Room for this many comets at once. */
const CAPACITY = 48

/** Middle and radius of everything a comet lights up, measured from the comet and by its size. */
export const TAIL_BOUNDS = { along: 17, radius: 23 } as const

/** A strip without a place of its own. */
const card = (kind: number, rows: number, columns: number) => net(rows, columns, (along, across) => ({ place: new Vector3(), sheet: [kind, along, across * 2 - 1, 0] }))

/** What the light of a star blows off a comet: broad dust that lags behind, and a thin straight stream of gas. */
export class Tails {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private readonly heads = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute
  private readonly beats = new InstancedBufferAttribute(new Float32Array(CAPACITY), 1).setUsage(DynamicDrawUsage) as InstancedBufferAttribute
  private count = 0

  constructor() {
    const cards = mergeGeometries([card(COMA, 1, 1), card(DUST, 28, 2), card(ION, 12, 2)])
    const geometry = new InstancedBufferGeometry()
    geometry.index = cards.index
    // Every corner finds its own place, but nothing is drawn without this list.
    geometry.setAttribute('position', cards.getAttribute('position') as BufferAttribute)
    geometry.setAttribute('aSheet', cards.getAttribute('aSheet') as BufferAttribute)
    geometry.setAttribute('aHead', this.heads)
    geometry.setAttribute('aBeat', this.beats)
    this.mesh = new Mesh(geometry, createMaterial())
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
  }

  begin(): void {
    this.count = 0
  }

  /** `offset` leads from the eye to the comet. */
  add(offset: Vector3, size: number, beat: number): void {
    if (this.count === CAPACITY) return
    this.heads.setXYZW(this.count, offset.x, offset.y, offset.z, size)
    this.beats.setX(this.count++, beat)
  }

  end(): void {
    this.mesh.visible = this.count > 0
    this.mesh.geometry.instanceCount = this.count
    this.heads.needsUpdate = this.beats.needsUpdate = this.count > 0
  }
}

const createMaterial = (): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { ...HAZE, ...CLOCK },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSheet;
      attribute vec4 aHead;
      attribute float aBeat;
      uniform vec4 uHazeSun;
      varying vec3 vSheet;
      varying vec3 vRay;
      varying float vBeat;
      varying float vTurned;
      void main() {
        vSheet = aSheet.xyz;
        vBeat = aBeat;
        vTurned = 1.0;
        float size = aHead.w;
        vec3 away = -uHazeSun.xyz;
        vec3 place;
        if (aSheet.x < 0.5) {
          vec3 ray = normalize(aHead.xyz);
          vec3 right = normalize(cross(ray, abs(ray.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          place = aHead.xyz + (right * aSheet.z + cross(right, ray) * (aSheet.y * 2.0 - 1.0)) * size * 5.0;
        } else {
          float isDust = 1.0 - step(1.5, aSheet.x);
          float s = aSheet.y;
          float reach = size * mix(${LENGTHS.ion.toFixed(1)}, ${LENGTHS.dust.toFixed(1)}, isDust);
          vec3 aside = normalize(cross(away, normalize(vec3(0.3, 1.0, 0.12))));
          float bend = ${BEND.toFixed(2)} * isDust;
          place = aHead.xyz + (away * s + aside * s * s * bend) * reach;
          vec3 course = normalize(away + aside * 2.0 * s * bend);
          vec3 across = cross(course, normalize(place));
          // Seen along its length a ribbon would be a line. The haze around the head has to do then.
          vTurned = smoothstep(0.04, 0.3, length(across));
          // A little behind the comet, which would drown in light otherwise.
          place += normalize(aHead.xyz) * size * 1.2 + normalize(across + 0.0001) * aSheet.z * size * mix(mix(0.55, 1.5, s), mix(1.5, 7.5, pow(s, 0.75)), isDust);
        }
        vRay = place;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vSheet;
      varying vec3 vRay;
      varying float vBeat;
      varying float vTurned;
      ${NOISE}
      ${HAZE_FUNCTION}
      void main() {
        // Corners may lie a tiny bit beyond the end, where powers of what is left would be no numbers.
        float s = vSheet.y, across = vSheet.z, left = max(1.0 - s, 0.0);
        vec3 dust = mix(uHazeLight, vec3(1.0, 0.86, 0.68), 0.6);
        vec3 light;
        if (vSheet.x < 0.5) {
          float r = length(vec2(across, s * 2.0 - 1.0));
          light = (mix(vec3(0.45, 0.85, 1.0), dust, 0.4) * exp(-r * 7.0) * 1.9 + vec3(0.35, 0.8, 0.95) * exp(-r * 3.2) * 0.3) * (1.0 - smoothstep(0.6, 1.0, r));
        } else if (vSheet.x < 1.5) {
          // Grains of one size stay together, which draws long threads.
          float threads = 0.62 + 0.5 * noise(vec3(across * 9.0, s * 1.4, vBeat * 40.0)) + 0.28 * noise(vec3(across * 27.0, s * 2.6, vBeat * 70.0));
          float drift = 0.8 + 0.35 * noise(vec3(across * 3.0, s * 9.0 - uTime * 0.12, vBeat * 20.0));
          float edges = exp(-across * across * 4.2) * (1.0 - smoothstep(0.75, 1.0, abs(across)));
          light = dust * max(threads, 0.0) * drift * edges * pow(left, 1.5) * smoothstep(0.0, 0.03, s) * 0.34;
        } else {
          float knots = 0.6 + 0.6 * noise(vec3(across * 5.0, s * 16.0 - uTime * 0.5, vBeat * 50.0));
          float edges = exp(-across * across * 7.0) * (1.0 - smoothstep(0.8, 1.0, abs(across)));
          light = vec3(0.28, 0.56, 1.0) * max(knots, 0.0) * edges * pow(left, 1.15) * smoothstep(0.0, 0.02, s) * 0.42;
        }
        gl_FragColor = vec4(light * vTurned * (1.0 - hazeAt(length(vRay) * 0.6)), 1.0);
        ${OUTPUT}
      }`,
  })
