import {
  DoubleSide,
  DynamicDrawUsage,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { PLACE_LOOKS } from '../../content/looks.ts'
import { random, randomBetween } from '../../sim/random.ts'
import type { PlaceId } from '../../sim/types.ts'
import { NOISE, OUTPUT } from '../glsl.ts'
import { HAZE, HAZE_FUNCTION } from '../haze.ts'

/** Edge of the block of space that travels with the camera. Anything leaving on one side returns on the other. */
const BOX = new Vector3(11000, 5200, 11000)
/** A curtain is gone before a ship flies through it. Otherwise one would see that it is flat. */
const NEAR = { gone: 350, full: 1500 }
const SIZE = { from: 700, to: 1900 }
/** Different clouds on one sheet. */
const SHEET = { columns: 4, rows: 2, size: 256 }
const KINDS = SHEET.columns * SHEET.rows

/** Paints a few clouds once. Their noise would be far too slow for every frame. */
function paintClouds(renderer: WebGLRenderer): WebGLRenderTarget {
  const target = new WebGLRenderTarget(SHEET.columns * SHEET.size, SHEET.rows * SHEET.size, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  })
  const quad = new FullScreenQuad(
    new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        layout(location = 0) out vec4 outColor;
        in vec2 vUv;
        ${NOISE}
        void main() {
          vec2 sheet = vUv * vec2(${SHEET.columns.toFixed(1)}, ${SHEET.rows.toFixed(1)});
          vec2 p = fract(sheet) * 2.0 - 1.0;
          float seed = dot(floor(sheet), vec2(1.0, ${SHEET.columns.toFixed(1)}));
          float r = length(p) * 1.04;
          float body = 0.5 + 0.9 * 2.0 * fbm(vec3(p * 1.7 + seed * 5.3, seed * 7.9), 6);
          float cover = pow(max(1.0 - r, 0.0), 1.3) * smoothstep(0.28, 0.95, body + (1.0 - r) * 0.35);
          outColor = vec4(vec3(1.0 - smoothstep(0.4, 1.1, body)), cover);
        }`,
    }),
  )
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  quad.render(renderer)
  renderer.setRenderTarget(previous)
  quad.material.dispose()
  quad.dispose()
  return target
}

interface Curtain {
  /** Place in the block, 0 to 1. */
  home: Vector3
  size: number
  turn: number
  kind: number
  strength: number
  offset: Vector3
  range: number
}

/** Wide veils of dust between the layers of rock. They give the emptiness a size. */
export class Curtains {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private readonly curtains: Curtain[]
  private readonly places: InstancedBufferAttribute
  private readonly moods: InstancedBufferAttribute
  private share = 0

  constructor(renderer: WebGLRenderer, count: number) {
    const dice = { randomState: 4711 }
    this.curtains = Array.from({ length: count }, (_, i) => ({
      home: new Vector3(random(dice), random(dice), random(dice)),
      size: randomBetween(dice, SIZE.from, SIZE.to),
      turn: random(dice) * Math.PI * 2,
      kind: i % KINDS,
      strength: randomBetween(dice, 0.35, 0.95),
      offset: new Vector3(),
      range: 0,
    }))
    const plane = new PlaneGeometry(1, 1)
    const geometry = new InstancedBufferGeometry()
    geometry.index = plane.index
    geometry.setAttribute('position', plane.getAttribute('position'))
    this.places = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage)
    this.moods = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
    geometry.setAttribute('aPlace', this.places)
    geometry.setAttribute('aMood', this.moods)
    const material = new ShaderMaterial({
      uniforms: { ...HAZE, uClouds: { value: paintClouds(renderer).texture } },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace;
        attribute vec3 aMood;
        varying vec2 vUv;
        varying vec3 vRay;
        varying float vStrength;
        void main() {
          vec3 ahead = normalize(aPlace.xyz);
          vec3 side = normalize(cross(ahead, vec3(0.0, 1.0, 0.0)));
          vec3 up = cross(side, ahead);
          float c = cos(aMood.x), s = sin(aMood.x);
          vec2 corner = mat2(c, s, -s, c) * position.xy * 2.0;
          vRay = aPlace.xyz + (side * corner.x + up * corner.y) * aPlace.w;
          vec2 sheet = vec2(mod(aMood.y, ${SHEET.columns.toFixed(1)}), floor(aMood.y / ${SHEET.columns.toFixed(1)}));
          vUv = (sheet + position.xy + 0.5) / vec2(${SHEET.columns.toFixed(1)}, ${SHEET.rows.toFixed(1)});
          vStrength = aMood.z;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vRay, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uClouds;
        varying vec2 vUv;
        varying vec3 vRay;
        varying float vStrength;
        ${HAZE_FUNCTION}
        void main() {
          vec4 cloud = texture2D(uClouds, vUv);
          vec3 way = normalize(vRay);
          float sun = max(dot(way, uHazeSun.xyz), 0.0);
          vec3 color = hazeColor(way) * 1.5 + uHazeLight * (pow(sun, 3.0) * 0.1 + pow(sun, 24.0) * 0.5) * uHazeSun.w;
          // Thin places let more light through.
          gl_FragColor = vec4(color * mix(0.55, 1.35, cloud.r), cloud.a * vStrength);
          ${OUTPUT}
        }`,
    })
    this.mesh = new Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
  }

  enter(place: PlaceId): void {
    this.share = PLACE_LOOKS[place].curtains
  }

  /** `calm` is 0 in the middle of a jump. */
  update(eye: Vector3, calm: number): void {
    this.mesh.visible = this.share * calm > 0
    if (!this.mesh.visible) return
    this.mesh.position.copy(eye)
    for (const curtain of this.curtains) {
      const { home, offset } = curtain
      offset.set(wrap(home.x, eye.x, BOX.x), wrap(home.y, eye.y, BOX.y), wrap(home.z, eye.z, BOX.z))
      curtain.range = offset.length()
    }
    // Veils only blend correctly from the farthest to the closest.
    this.curtains.sort((a, b) => b.range - a.range)
    for (const [i, { offset, size, turn, kind, strength, range }] of this.curtains.entries()) {
      const edge = Math.max(Math.abs(offset.x) / BOX.x, Math.abs(offset.y) / BOX.y, Math.abs(offset.z) / BOX.z) * 2
      const seen = MathUtils.smoothstep(range, NEAR.gone, NEAR.full) * (1 - MathUtils.smoothstep(edge, 0.75, 1))
      this.places.setXYZW(i, offset.x, offset.y, offset.z, size)
      this.moods.setXYZ(i, turn, kind, strength * seen * this.share * calm)
    }
    this.places.needsUpdate = this.moods.needsUpdate = true
  }
}

const wrap = (home: number, eye: number, edge: number): number => MathUtils.euclideanModulo(home * edge - eye, edge) - edge / 2
