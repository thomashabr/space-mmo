import { BackSide, Color, CylinderGeometry, Mesh, type Quaternion, ShaderMaterial, Vector3 } from 'three'
import { NOISE, OUTPUT } from '../glsl.ts'

/** Meters. Wide enough for the camera behind the ship. */
const RADIUS = 78
const LENGTH = 3400
/** How much of the tunnel lies behind the ship. */
const BEHIND = 0.12

/** A drive tears space open in the color of its flame. The old gates burn it open. */
const TUNNELS = {
  hyperjump: { wall: new Color('#0b1a4a'), vein: new Color('#8fc4ff'), threads: 0.35 },
  gate: { wall: new Color('#3a0d06'), vein: new Color('#ffb35c'), threads: 1 },
}

export interface TunnelState {
  /** 0 outside, 1 inside. */
  depth: number
  /** The far end already opens. */
  leaving: boolean
  way: keyof typeof TUNNELS
  /** Light of the star at the far end. */
  ahead: Color
}

/** The way between two stars: walls of torn light that rush by, with the next star at the end. */
export class Tunnel {
  readonly mesh: Mesh<CylinderGeometry, ShaderMaterial>
  private readonly uniforms = {
    uTime: { value: 0 },
    uDepth: { value: 0 },
    uLeaving: { value: 0 },
    uThreads: { value: 0 },
    uWall: { value: new Color() },
    uVein: { value: new Color() },
    uAhead: { value: new Color() },
    uHeading: { value: new Vector3() },
  }

  constructor() {
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: BackSide,
      vertexShader: /* glsl */ `
        varying vec3 vPoint, vRay;
        void main() {
          vPoint = position;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vRay = world.xyz - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uDepth, uLeaving, uThreads;
        uniform vec3 uWall, uVein, uAhead, uHeading;
        varying vec3 vPoint, vRay;
        ${NOISE}
        void main() {
          // 0 straight ahead, 1 behind.
          float aside = acos(clamp(dot(normalize(vRay), uHeading), -1.0, 1.0)) / 3.14159265;
          // Going in, the tunnel opens ahead and swallows the ship. Coming out, the new sky opens in the same spot.
          float edge = mix(aside - uDepth * 1.15, (1.0 - uDepth) * 1.15 - aside, uLeaving);
          float inside = 1.0 - smoothstep(-0.05, 0.0, edge);
          if (inside <= 0.0) discard;

          float along = -vPoint.z / 210.0;
          vec2 around = vPoint.xy / max(length(vPoint.xy), 0.001);
          float twist = along * 0.16 + uTime * 0.35;
          around = mat2(cos(twist), -sin(twist), sin(twist), cos(twist)) * around;
          float rush = along + uTime * 6.5;
          vec3 p = vec3(around * 1.7, rush * 0.42);
          float broad = noise(p) + noise(p * 2.1 + 9.0) * 0.5;
          vec3 q = vec3(around * 4.6 + broad * 0.7, rush * 0.62);
          float web = pow(clamp(1.0 - abs(noise(q)) * 2.6, 0.0, 1.0), 5.0) + pow(clamp(1.0 - abs(noise(q * 2.2 + 5.0)) * 2.6, 0.0, 1.0), 6.0) * 0.6;
          float streaks = noise(vec3(around * 15.0, rush * 0.24)) * 0.6 + noise(vec3(around * 38.0, rush * 0.16)) * 0.5;
          float light = mix(max(streaks + broad * 0.55, 0.0) * 1.7, web * (0.7 + broad), uThreads);

          // Far walls melt into the light of the star that waits there.
          float far = smoothstep(0.075, 0.004, aside);
          vec3 color = uWall * (0.55 + broad * 0.8) + uVein * light * light * 1.35;
          color = mix(color, uAhead * 2.6, far * far) + uAhead * exp(-aside * 26.0) * 0.9;
          // A torn, burning edge.
          float rim = smoothstep(-0.13, -0.02, edge) * (1.0 - step(0.999, uDepth));
          color += uVein * rim * (1.4 + broad * 2.0);
          gl_FragColor = vec4(color, inside);
          ${OUTPUT}
        }`,
    })
    const geometry = new CylinderGeometry(RADIUS, RADIUS, LENGTH, 64, 24).rotateX(Math.PI / 2).translate(0, 0, LENGTH * (BEHIND - 0.5))
    this.mesh = new Mesh(geometry, material)
    this.mesh.frustumCulled = false
    // Flames and trails of the ship burn in front of the walls.
    this.mesh.renderOrder = -20
    this.mesh.visible = false
  }

  update(ship: Vector3, heading: Quaternion, state: TunnelState | null, dt: number): void {
    this.mesh.visible = state !== null && state.depth > 0
    if (!state || !this.mesh.visible) return
    const { uniforms } = this
    const { wall, vein, threads } = TUNNELS[state.way]
    this.mesh.position.copy(ship)
    this.mesh.quaternion.copy(heading)
    uniforms.uHeading.value.set(0, 0, -1).applyQuaternion(heading)
    uniforms.uTime.value += dt
    uniforms.uDepth.value = state.depth
    uniforms.uLeaving.value = state.leaving ? 1 : 0
    uniforms.uThreads.value = threads
    uniforms.uWall.value.copy(wall)
    uniforms.uVein.value.copy(vein)
    uniforms.uAhead.value.copy(state.ahead)
  }
}
