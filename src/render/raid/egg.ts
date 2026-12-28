import { BufferAttribute, Color, Group, IcosahedronGeometry, MathUtils, Mesh, ShaderMaterial, Vector3 } from 'three'
import type { Egg } from '../../sim/types.ts'
import type { SpriteBatch } from '../effects/sprites.ts'
import { OUTPUT } from '../glsl.ts'
import { copyVec, placeBetween } from '../pose.ts'

/** Light of everything he leaves behind. */
export const TREASURE = new Color('#ff9a35')
const SPARKLE = new Color('#ffd28a')
/** Half of its height in meters. */
const SIZE = 9
const RAYS = 14

const course = new Vector3()
const ray = new Vector3()

/** What he leaves behind: an egg cut like a gem, with fire inside. */
export class EggView {
  readonly group = new Group()
  private readonly shell: Mesh
  private readonly uTime = { value: 0 }

  constructor() {
    this.shell = new Mesh(createShell(), createOpal(this.uTime))
    this.group.add(this.shell)
    this.group.visible = false
  }

  update(egg: Egg | null, alpha: number, dt: number, sprites: SpriteBatch): void {
    this.group.visible = egg !== null
    if (!egg) return
    this.uTime.value += dt
    const time = this.uTime.value
    const { position, rotation } = this.group
    placeBetween(position, egg, alpha)
    rotation.set(Math.sin(time * 0.9) * 0.14, time * 0.9, 0)
    const grown = MathUtils.smoothstep(egg.age, 0, 1.2)
    this.shell.scale.setScalar(SIZE * grown)

    sprites.glow(position, 46 * grown, TREASURE, 0.2 + 0.05 * Math.sin(time * 3))
    const wave = (time * 0.6) % 1
    sprites.ring(position, 12 + wave * 60, TREASURE, 0.7 * (1 - wave) * grown)
    const speed = copyVec(course, egg.velocity).length()
    const resting = 1 - MathUtils.smoothstep(speed, 40, 160)
    const rays = resting > 0 ? RAYS : 0
    for (let i = 0; i < rays; i++) {
      const angle = (i / RAYS) * Math.PI * 2 + time * 0.2
      ray.set(Math.cos(angle), Math.sin(angle), Math.sin(i * 2.3) * 0.3).normalize()
      const reach = 24 + 12 * Math.sin(time * 1.7 + i * 1.9)
      sprites.streak(ray.clone().multiplyScalar(-reach).add(position), ray, reach * 1.2, 0.8, SPARKLE, 0.8 * resting * grown)
    }
    if (resting < 1) sprites.streak(position.clone().addScaledVector(course, -28 / speed), course.divideScalar(speed), 64, 9, TREASURE, 1.6 * (1 - resting))
  }
}

/** Flat facets. Every corner of a facet knows the way to the opposite edge, so that edges can be drawn. */
function createShell(): IcosahedronGeometry {
  const shape = new IcosahedronGeometry(1, 1)
  const position = shape.getAttribute('position')
  const corners = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    // Narrower towards the top, like every egg
    const slim = 0.77 - y * 0.12
    position.setXYZ(i, position.getX(i) * slim, y, position.getZ(i) * slim)
    corners[i * 3 + (i % 3)] = 1
  }
  shape.setAttribute('aCorner', new BufferAttribute(corners, 3))
  shape.computeVertexNormals()
  return shape
}

/** Fire opal: red glass, a glowing heart and a shimmer from gold to violet in the facets that turn away. */
function createOpal(uTime: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime },
    vertexShader: /* glsl */ `
      attribute vec3 aCorner;
      varying vec3 vNormal;
      varying vec3 vToEye;
      varying vec3 vCorner;
      varying vec3 vFacet;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalMatrix * normal;
        vToEye = -view.xyz;
        vCorner = aCorner;
        vFacet = normal;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vToEye;
      varying vec3 vCorner;
      varying vec3 vFacet;
      void main() {
        vec3 normal = normalize(vNormal);
        float facing = clamp(dot(normal, normalize(vToEye)), 0.0, 1.0);
        float own = fract(sin(dot(floor(vFacet * 40.0), vec3(12.9, 78.2, 37.7))) * 43758.5);
        float hue = 6.2832 * (facing * 0.9 + own * 0.6 + uTime * 0.08);
        vec3 shimmer = vec3(1.0, 0.3 + 0.28 * cos(hue), 0.22 + 0.4 * sin(hue));
        float pulse = 0.85 + 0.15 * sin(uTime * 3.0);
        vec3 fire = mix(vec3(0.5, 0.06, 0.01), vec3(1.0, 0.5, 0.14), pow(facing, 2.0) * (0.55 + 0.45 * own)) * (0.25 + 1.0 * pow(facing, 4.0)) * pulse;
        vec3 color = fire + max(shimmer, 0.0) * (0.1 + 0.6 * pow(1.0 - facing, 1.6));
        // A few facets at a time throw the light right into the eyes.
        color += vec3(1.0, 0.9, 0.7) * pow(max(sin(own * 6.2832 + uTime * 2.2), 0.0), 60.0) * 0.9;
        float away = min(vCorner.x, min(vCorner.y, vCorner.z));
        color += vec3(1.0, 0.72, 0.36) * (1.0 - smoothstep(0.0, 0.03, away)) * 0.9;
        gl_FragColor = vec4(color, 1.0);
        ${OUTPUT}
      }`,
  })
}
