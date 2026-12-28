import { AdditiveBlending, BufferAttribute, BufferGeometry, type DataTexture, DoubleSide, ShaderMaterial, Vector3 } from 'three'
import { TONGUES } from '../../effects/tongues.ts'
import { OUTPUT } from '../../glsl.ts'
import { createFire, type Fire } from '../../structures/firebird/fire.ts'

/** Meters to both sides of a feather, and where its flames begin and end compared to its length. */
const WIDTH = 4.4
const FROM = 0.3
const TO = 1.62
const ROWS = 10

/** What burns in the reborn Firebird and in his embers. */
export class RebornFire {
  /** Shows between the stones. */
  readonly core: Fire = createFire(4.5)
  /** Trails behind the feathers. */
  readonly flames: ShaderMaterial
  private readonly uBurn = { value: 1 }

  constructor(noise: DataTexture) {
    this.flames = new ShaderMaterial({
      uniforms: { uTime: this.core.time, uNoise: { value: noise }, uBurn: this.uBurn },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        attribute vec3 aSpot;
        varying vec3 vSpot;
        void main() {
          vSpot = aSpot;
          float loose = aSpot.y * aSpot.y;
          vec3 waving = position;
          waving.x += sin(uTime * 5.1 - aSpot.y * 6.0 + aSpot.z * 9.0) * loose * 1.5;
          waving.y += sin(uTime * 4.3 - aSpot.y * 5.0 + aSpot.z * 5.0) * loose * 1.9;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(waving, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uBurn;
        uniform sampler2D uNoise;
        varying vec3 vSpot;
        ${TONGUES}
        void main() {
          gl_FragColor = vec4(tongues(vSpot.xy, vSpot.z, uBurn), 1.0);
          ${OUTPUT}
        }`,
    })
  }

  /** `heat` 1 is a healthy fire. */
  update(time: number, heat: number): void {
    this.core.time.value = time
    this.core.heat.value = heat * (1.05 + 0.15 * Math.sin(time * 5.3))
    this.uBurn.value = heat
  }
}

/** One sheet of flames for every feather. */
export function flameSheets(feathers: readonly { root: Vector3; tip: Vector3 }[]): BufferGeometry {
  const positions: number[] = []
  const spots: number[] = []
  const indices: number[] = []
  const up = new Vector3(0, 1, 0)
  const point = new Vector3()
  feathers.forEach(({ root, tip }, i) => {
    const along = tip.clone().sub(root)
    const across = new Vector3().crossVectors(along, up).setLength(WIDTH)
    for (let row = 0; row <= ROWS; row++) {
      for (const side of [-1, 0, 1]) {
        point.copy(root).addScaledVector(along, FROM + (row / ROWS) * (TO - FROM)).addScaledVector(across, side)
        const corner = positions.length / 3
        positions.push(point.x, point.y - 0.5, point.z)
        spots.push(side, row / ROWS, i * 0.371)
        if (row < ROWS && side < 1) indices.push(corner, corner + 3, corner + 1, corner + 1, corner + 3, corner + 4)
      }
    }
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('aSpot', new BufferAttribute(new Float32Array(spots), 3))
  return geometry.setIndex(indices)
}
