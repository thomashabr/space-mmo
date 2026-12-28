import { ShaderMaterial } from 'three'
import { NOISE, OUTPUT } from '../../glsl.ts'

/** The fire that shows between plates of stone. */
export interface Fire {
  material: ShaderMaterial
  /** 0 is cold ash, 1 a healthy fire, more burns out to white. */
  heat: { value: number }
  time: { value: number }
}

/**
 * Light with a dark crust drifting over it. Colors come from the shape, copies may add
 * a strength of their own. `grain` above 1 makes the crust finer, for smaller things.
 */
export function createFire(grain = 1): Fire {
  const heat = { value: 1 }
  const time = { value: 0 }
  const material = new ShaderMaterial({
    uniforms: { uHeat: heat, uTime: time },
    vertexColors: true,
    vertexShader: /* glsl */ `
      varying vec3 vColor;
      varying vec3 vPoint;
      varying float vHeat;
      void main() {
        vColor = color;
        vPoint = position * ${grain.toFixed(2)};
        vHeat = 1.0;
        vec4 local = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          local = instanceMatrix * local;
          vPoint += float(gl_InstanceID) * 31.7;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vHeat = instanceColor.r;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * local;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uHeat, uTime;
      varying vec3 vColor;
      varying vec3 vPoint;
      varying float vHeat;
      ${NOISE}
      void main() {
        float crust = noise(vPoint * 0.09 - vec3(0.0, uTime * 0.12, uTime * 0.3)) + 0.55 * noise(vPoint * 0.23 + uTime * 0.17);
        float open = smoothstep(-0.36, 0.5, crust);
        float heat = uHeat * vHeat;
        vec3 fire = vColor * mix(vec3(0.16, 0.07, 0.05), vec3(1.0), open) * (0.55 + 0.9 * open);
        // Dying fire turns red before it turns black.
        fire *= mix(vec3(1.0, 0.32, 0.12), vec3(1.0), clamp(heat, 0.0, 1.0));
        gl_FragColor = vec4(fire * heat * 1.35, 1.0);
        ${OUTPUT}
      }`,
  })
  return { material, heat, time }
}
