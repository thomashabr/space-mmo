import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  type Color,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import { OUTPUT } from '../glsl.ts'

const POINTS = 48
/** Seconds between recorded points. The newest one always sticks to the ship. */
const SPACING = 1 / 16

export interface TrailStyle {
  color: Color
  width: number
  seconds: number
}

/** A ribbon of light a ship draws behind itself. */
export class Trail {
  readonly points: { position: Vector3; age: number; strength: number }[] = []
  readonly style: TrailStyle
  released = false
  private sinceLast = 0

  constructor(style: TrailStyle) {
    this.style = style
  }

  /** Call every frame with the point the ribbon grows from. */
  extend(position: Vector3, strength: number, dt: number): void {
    this.sinceLast += dt
    const head = this.points[0]
    if (!head || this.sinceLast >= SPACING) {
      this.sinceLast = 0
      this.points.unshift({ position: position.clone(), age: 0, strength })
      if (this.points.length > POINTS) this.points.pop()
      return
    }
    head.position.copy(position)
    head.strength = strength
    head.age = 0
  }

  grow(dt: number): void {
    for (const point of this.points) point.age += dt
    while (this.points.length > 0 && this.points[this.points.length - 1].age > this.style.seconds) this.points.pop()
  }

  /** Cuts the ribbon, for example when the ship appears somewhere else. */
  clear(): void {
    this.points.length = 0
  }
}

/** Draws all ribbons in one call. */
export class Trails {
  readonly mesh: Mesh
  private readonly trails: Trail[] = []
  private readonly capacity: number
  private readonly geometry = new BufferGeometry()
  private readonly positions: BufferAttribute
  private readonly tangents: BufferAttribute
  private readonly colors: BufferAttribute
  private readonly indices: BufferAttribute
  private readonly tangent = new Vector3()

  constructor(capacity: number) {
    this.capacity = capacity
    const vertices = capacity * POINTS * 2
    const attribute = (name: string, size: number) => {
      const created = new BufferAttribute(new Float32Array(vertices * size), size).setUsage(DynamicDrawUsage)
      this.geometry.setAttribute(name, created)
      return created as BufferAttribute
    }
    this.positions = attribute('position', 3)
    // The fourth number is the signed half width.
    this.tangents = attribute('aTangent', 4)
    this.colors = attribute('aColor', 3)
    this.indices = new BufferAttribute(new Uint32Array(capacity * (POINTS - 1) * 6), 1).setUsage(DynamicDrawUsage)
    this.geometry.setIndex(this.indices)
    this.mesh = new Mesh(this.geometry, createMaterial())
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 9
  }

  create(style: TrailStyle): Trail {
    const trail = new Trail(style)
    this.trails.push(trail)
    return trail
  }

  update(dt: number): void {
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const trail = this.trails[i]
      trail.grow(dt)
      // A released ribbon stays until its light fades out.
      if (trail.released && trail.points.length === 0) this.trails.splice(i, 1)
    }
    let vertex = 0
    let index = 0
    for (const trail of this.trails.slice(0, this.capacity)) {
      const { points, style } = trail
      for (let i = 0; i < points.length; i++) {
        const { position, age, strength } = points[i]
        const newer = points[Math.max(i - 1, 0)].position
        const older = points[Math.min(i + 1, points.length - 1)].position
        this.tangent.subVectors(newer, older)
        const life = Math.max(0, 1 - age / style.seconds)
        const light = life * life * strength
        // Starts in one point, or its cut end would show.
        const width = style.width * (0.35 + 0.65 * life) * Math.min(1, (1 - life) * 8)
        for (const side of [1, -1]) {
          this.positions.setXYZ(vertex, position.x, position.y, position.z)
          this.tangents.setXYZW(vertex, this.tangent.x, this.tangent.y, this.tangent.z, side * width)
          this.colors.setXYZ(vertex, style.color.r * light, style.color.g * light, style.color.b * light)
          vertex++
        }
        if (i === 0) continue
        for (const corner of [-4, -3, -2, -2, -3, -1]) this.indices.setX(index++, vertex + corner)
      }
    }
    this.geometry.setDrawRange(0, index)
    for (const attribute of [this.positions, this.tangents, this.colors, this.indices]) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, (attribute === this.indices ? index : vertex) * attribute.itemSize)
      attribute.needsUpdate = true
    }
  }
}

function createMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aTangent;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vSide;
      void main() {
        vSide = sign(aTangent.w);
        vec3 toEye = cameraPosition - position;
        // A ribbon passing right by the camera would look like a solid beam.
        vColor = aColor * smoothstep(2.0, 30.0, length(toEye));
        vec3 side = cross(aTangent.xyz, toEye);
        float size = length(side);
        side = size > 0.0001 ? side / size : vec3(0.0);
        float width = max(abs(aTangent.w), length(toEye) * 0.0009);
        gl_Position = projectionMatrix * viewMatrix * vec4(position + side * width * vSide, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vSide;
      void main() {
        gl_FragColor = vec4(vColor * (1.0 - vSide * vSide), 1.0);
        ${OUTPUT}
      }`,
  })
}
