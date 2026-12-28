import { Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { OUTPUT } from '../../glsl.ts'
import { LIGHT } from '../../palette.ts'
import { DIALS } from './shape.ts'

export interface Dial {
  mesh: Mesh
  value: { value: number }
}

/** Round instruments set into the dashboard: shield, speed and energy. */
export function createDials(): Dial[] {
  return DIALS.map(({ position, turn, size }) => {
    const value = { value: 0 }
    const mesh = new Mesh(new PlaneGeometry(size, size), createDialMaterial(value))
    mesh.position.copy(position)
    mesh.rotation.copy(turn)
    mesh.renderOrder = 1
    return { mesh, value }
  })
}

function createDialMaterial(value: Dial['value']): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uValue: value, uColor: { value: LIGHT.friend } },
    transparent: true,
    depthWrite: false,
    // Flat dials on a curved dashboard would sink into it at the edges.
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec2 vPoint;
      void main() {
        vPoint = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uValue;
      uniform vec3 uColor;
      varying vec2 vPoint;
      float line(float distance, float width) {
        float soft = fwidth(distance);
        return 1.0 - smoothstep(width - soft, width + soft, abs(distance));
      }
      void main() {
        float r = length(vPoint);
        // Runs clockwise from the lower left over 270 degrees.
        float turn = fract(atan(vPoint.x, vPoint.y) / 6.2831853 + 0.375) / 0.75;
        float inScale = step(turn, 1.0);
        float ticks = line(fract(turn * 10.0 + 0.5) - 0.5, 0.035) * step(0.7, r) * step(r, 0.8) * inScale;
        float track = line(r - 0.9, 0.012) * inScale;
        float filled = line(r - 0.9, 0.055) * step(turn, uValue) * inScale;
        float light = max(filled, max(ticks * 0.55, track * 0.5));
        float plate = 1.0 - smoothstep(0.97, 1.0, r);
        gl_FragColor = vec4(mix(vec3(0.004, 0.012, 0.016), uColor * 0.9, light), plate);
        ${OUTPUT}
      }`,
  })
}
