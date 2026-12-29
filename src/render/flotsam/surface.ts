import { DoubleSide, type IUniform, MeshStandardMaterial, type MeshStandardMaterialParameters } from 'three'
import { HAZE, HAZE_FUNCTION } from '../haze.ts'

// Surfaces that no shipyard could build. They pulse, flap, glow and let light through, but
// the star, the haze and the clouds treat them like everything else.

/** Seconds that have passed for everything that moves by itself. */
export const CLOCK = { uTime: { value: 0 } }

export interface SurfaceCode {
  /** Surfaces with the same name share a shader. */
  name: string
  uniforms?: Record<string, IUniform>
  /** Functions for the motion and for the skin. */
  tools?: string
  /**
   * Moves `place` and may lean `facing`. Knows `aSheet`, four numbers that the shape was
   * given for this, `aLife` with the beat and the tint of the thing, and `uTime`.
   */
  motion?: string
  /**
   * Sets `tone`, `glow`, `alpha`, `rough` and `metal`, `bump` for dents and bulges in
   * meters, and `shade`, which is 1 where all of the sky gets in. Knows `tint`, the color of the thing, `edge`, which is 1 where the surface turns
   * away from the eye, and `vSheet`, `vLife`, `vSpot` and `uTime`.
   */
  skin: string
}

const VERTEX = /* glsl */ `
attribute vec4 aSheet;
attribute vec2 aLife;
uniform float uTime;
varying vec4 vSheet;
varying vec3 vSpot;
varying vec3 vRay;
flat varying vec2 vLife;
`

const FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec4 vSheet;
varying vec3 vSpot;
varying vec3 vRay;
flat varying vec2 vLife;
${HAZE_FUNCTION}
`

/** Leans the light over the slopes of `bump`. */
const RELIEF = /* glsl */ `
{
  vec3 alongX = dFdx(-vViewPosition), alongY = dFdy(-vViewPosition);
  vec3 a = cross(alongY, normal), b = cross(normal, alongX);
  float area = dot(alongX, a);
  normal = normalize(abs(area) * normal - sign(area) * (dFdx(bump) * a + dFdy(bump) * b));
}
`

/** For shapes that carry `aSheet` and are drawn many times at once. Pieces of them are seen from inside as well. */
export function createSurface({ name, uniforms, tools = '', motion = '', skin }: SurfaceCode, parameters: MeshStandardMaterialParameters = {}): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ side: DoubleSide, forceSinglePass: true, ...parameters })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, HAZE, CLOCK, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX}\n${tools}`)
      .replace('#include <beginnormal_vertex>', `vec3 place = position;\nvec3 facing = normal;\n${motion}\nvec3 objectNormal = facing;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = place;\nvSheet = aSheet;\nvLife = aLife;\nvSpot = position;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT}\n${tools}`)
      .replace(
        '#include <color_fragment>',
        `vec3 tint = vColor.rgb;
        float edge = saturate(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))));
        vec3 tone = tint, glow = vec3(0.0);
        float alpha = 1.0, rough = 0.5, metal = 0.0, bump = 0.0, shade = 1.0;
        ${skin}
        diffuseColor = vec4(tone, alpha);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', skin.includes('bump') ? RELIEF : '')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;')
      .replace(
        '#include <aomap_fragment>',
        `reflectedLight.directDiffuse *= ripplesAt(vRay);
        reflectedLight.indirectDiffuse *= shade;
        reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), shade, material.roughness);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `${material.transparent ? '// Reflections stay visible even where the thing itself is clear.\ndiffuseColor.a = clamp(diffuseColor.a + dot(totalSpecular, vec3(0.6)), 0.0, 1.0);' : ''}
        outgoingLight = inHaze(outgoingLight, vRay);
        #include <opaque_fragment>`,
      )
  }
  material.customProgramCacheKey = () => `flotsam ${name}`
  return material
}
