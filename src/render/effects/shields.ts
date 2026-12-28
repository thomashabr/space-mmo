import { AdditiveBlending, type Color, Group, Mesh, type Object3D, Quaternion, ShaderMaterial, SphereGeometry, Vector3 } from 'three'
import { OUTPUT } from '../glsl.ts'

const SECONDS = 0.55
const POOL_SIZE = 10

interface Ripple {
  mesh: Mesh
  uniforms: { uAge: { value: number }; uHit: { value: Vector3 }; uColor: { value: Color }; uStrength: { value: number } }
  /** The ship. Its shield travels and turns with it. */
  ship: Object3D | null
}

interface ShieldShape {
  radius: number
  stretch?: number
  upright?: boolean
}

/** Circles running over an invisible shield from the point where it was hit. */
export class ShieldRipples {
  readonly group = new Group()
  private readonly ripples: Ripple[] = []
  private readonly turn = new Quaternion()
  private next = 0

  constructor(color: Color) {
    const geometry = new SphereGeometry(1, 48, 32)
    for (let i = 0; i < POOL_SIZE; i++) {
      const uniforms = {
        uAge: { value: 1 },
        uHit: { value: new Vector3(0, 0, 1) },
        uColor: { value: color },
        uStrength: { value: 1 },
      }
      const mesh = new Mesh(geometry, createMaterial(uniforms))
      mesh.visible = false
      mesh.renderOrder = 7
      this.group.add(mesh)
      this.ripples.push({ mesh, uniforms, ship: null })
    }
  }

  /** The shield is as wide as `radius` and longer by `stretch` at both ends. Ships that fly standing up are tall instead. */
  spawn(ship: Object3D, { radius, stretch = 0, upright = false }: ShieldShape, hit: Vector3, color: Color, strength: number): void {
    const ripple = this.ripples[this.next]
    this.next = (this.next + 1) % this.ripples.length
    ripple.ship = ship
    ripple.mesh.visible = true
    if (upright) ripple.mesh.scale.set(radius, radius + stretch, radius)
    else ripple.mesh.scale.set(radius, radius, radius + stretch)
    // Seen from the ship and measured in shields, every shield is the same ball.
    ripple.uniforms.uHit.value.subVectors(hit, ship.position).applyQuaternion(this.turn.copy(ship.quaternion).invert()).divide(ripple.mesh.scale).normalize()
    ripple.uniforms.uColor.value = color
    ripple.uniforms.uStrength.value = strength
    ripple.uniforms.uAge.value = 0
  }

  update(dt: number): void {
    for (const { mesh, uniforms, ship } of this.ripples) {
      if (!mesh.visible || !ship) continue
      uniforms.uAge.value += dt / SECONDS
      mesh.position.copy(ship.position)
      mesh.quaternion.copy(ship.quaternion)
      if (uniforms.uAge.value >= 1) mesh.visible = false
    }
  }
}

function createMaterial(uniforms: Ripple['uniforms']): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vPoint;
      varying float vRim;
      void main() {
        vPoint = position;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vRim = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAge, uStrength;
      uniform vec3 uHit, uColor;
      varying vec3 vPoint;
      varying float vRim;
      void main() {
        float away = acos(clamp(dot(normalize(vPoint), uHit), -1.0, 1.0));
        float front = uAge * 2.6;
        float wave = exp(-pow((away - front) * 3.2, 2.0));
        float lines = smoothstep(0.55, 1.0, sin(away * 46.0 - uAge * 9.0) * 0.5 + 0.5);
        float strength = wave * (0.12 + lines * 0.9) + exp(-away * 7.0) * (1.0 - uAge) * 0.8;
        strength *= pow(max(1.0 - uAge, 0.0), 1.4) * (0.4 + clamp(vRim, 0.0, 1.0) * 0.9) * uStrength;
        gl_FragColor = vec4(uColor * strength, 1.0);
        ${OUTPUT}
      }`,
  })
}
