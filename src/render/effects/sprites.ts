import {
  AdditiveBlending,
  type Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three'
import { OUTPUT } from '../glsl.ts'

const GLOW = 0
const RING = 1
const STREAK = 2
const BEAM = 3

const middle = new Vector3()
const course = new Vector3()

/**
 * Everything made of pure light: shots, sparks, flashes, shockwaves. Sprites are
 * laid out anew every frame and drawn in a single call, no matter how many.
 */
export class SpriteBatch {
  readonly mesh: Mesh
  private readonly geometry = new InstancedBufferGeometry()
  private readonly centers: InstancedBufferAttribute
  private readonly axes: InstancedBufferAttribute
  private readonly colors: InstancedBufferAttribute
  /** Half width, half length, kind. */
  private readonly shapes: InstancedBufferAttribute
  private readonly capacity: number
  private count = 0

  constructor(capacity: number) {
    this.capacity = capacity
    const quad = new PlaneGeometry(2, 2)
    this.geometry.index = quad.index
    this.geometry.setAttribute('position', quad.getAttribute('position'))
    const attribute = (name: string) => {
      const created = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
      this.geometry.setAttribute(name, created)
      return created as InstancedBufferAttribute
    }
    this.centers = attribute('aCenter')
    this.axes = attribute('aAxis')
    this.colors = attribute('aColor')
    this.shapes = attribute('aShape')
    this.mesh = new Mesh(this.geometry, createMaterial())
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 10
  }

  begin(): void {
    this.count = 0
  }

  glow(position: Vector3, radius: number, color: Color, strength: number): void {
    this.add(GLOW, position, null, radius, radius, color, strength)
  }

  ring(position: Vector3, radius: number, color: Color, strength: number): void {
    this.add(RING, position, null, radius, radius, color, strength)
  }

  /** A line of light with its bright end pointing along `direction`. */
  streak(position: Vector3, direction: Vector3, length: number, width: number, color: Color, strength: number): void {
    this.add(STREAK, position, direction, width / 2, length / 2, color, strength)
  }

  /** A ray that is equally bright all the way. */
  beam(from: Vector3, to: Vector3, width: number, color: Color, strength: number): void {
    course.subVectors(to, from)
    const length = course.length()
    this.add(BEAM, middle.copy(from).addScaledVector(course, 0.5), course.divideScalar(length || 1), width / 2, length / 2, color, strength)
  }

  end(): void {
    this.geometry.instanceCount = this.count
    for (const attribute of [this.centers, this.axes, this.colors, this.shapes]) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, this.count * 3)
      attribute.needsUpdate = true
    }
  }

  private add(
    kind: number,
    position: Vector3,
    axis: Vector3 | null,
    width: number,
    length: number,
    color: Color,
    strength: number,
  ): void {
    if (this.count >= this.capacity || strength <= 0) return
    const i = this.count++
    this.centers.setXYZ(i, position.x, position.y, position.z)
    if (axis) this.axes.setXYZ(i, axis.x, axis.y, axis.z)
    this.colors.setXYZ(i, color.r * strength, color.g * strength, color.b * strength)
    this.shapes.setXYZ(i, width, length, kind)
  }
}

function createMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aCenter, aAxis, aColor, aShape;
      varying vec2 vPoint;
      varying vec3 vColor;
      varying float vKind;
      void main() {
        vPoint = position.xy;
        vColor = aColor;
        vKind = aShape.z;
        vec3 toEye = cameraPosition - aCenter;
        // Never thinner than about a pixel, or distant shots would flicker.
        float least = length(toEye) * 0.0011;
        vec2 size = max(aShape.xy, vec2(least));
        if (vKind < 1.5) {
          // A flash that reaches the camera would white out the whole screen.
          vColor *= smoothstep(0.3, 1.3, length(toEye) / size.x);
        }
        if (vKind > 1.5) {
          vec3 side = normalize(cross(aAxis, toEye));
          vec3 world = aCenter + aAxis * position.y * size.y + side * position.x * size.x;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        } else {
          vec4 view = viewMatrix * vec4(aCenter, 1.0);
          view.xy += position.xy * size;
          gl_Position = projectionMatrix * view;
        }
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vPoint;
      varying vec3 vColor;
      varying float vKind;
      void main() {
        float r = length(vPoint);
        float strength;
        if (vKind < 0.5) {
          strength = exp(-r * r * 5.5) * (1.0 - smoothstep(0.7, 1.0, r));
        } else if (vKind < 1.5) {
          float band = (r - 0.9) / 0.035;
          strength = exp(-band * band) + smoothstep(0.35, 0.9, r) * step(r, 0.9) * 0.16;
        } else {
          strength = exp(-vPoint.x * vPoint.x * 5.0) * smoothstep(1.0, vKind < 2.5 ? 0.8 : 0.995, abs(vPoint.y));
          if (vKind < 2.5) strength *= 0.2 + 0.8 * smoothstep(-1.0, 0.9, vPoint.y);
        }
        // The hottest part burns out to white.
        vec3 heat = vec3(max(vColor.r, max(vColor.g, vColor.b))) * pow(strength, 5.0) * 0.8;
        gl_FragColor = vec4(vColor * strength + heat, 1.0);
        ${OUTPUT}
      }`,
  })
}
