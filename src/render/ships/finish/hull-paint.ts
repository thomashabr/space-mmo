import { Color, MeshStandardMaterial, type Texture, Vector2 } from 'three'
import { HAZE, HAZE_FUNCTION } from '../../haze.ts'
import { DETAIL_TILE } from '../kit/sheet.ts'
import type { Coat } from './coat.ts'
import { HULL_TILE, type HullMaps } from './hull-maps.ts'

/** How a surface takes the light. */
export interface HullFinish {
  /** Below 1 is glossier than ordinary paint, above 1 more matt. */
  roughness: number
  metalness: number
  /** Strength of reflections. */
  shine: number
  /** Depth of seams and rivets. */
  relief: number
  /** How much neighbouring panels differ in tone. */
  contrast: number
  /** How far edges are scuffed, from 0 to 1. */
  wear: number
  /** What the scuffs reveal. */
  bare: string
  grime: number
  /** Brightness of windows and lamps. */
  lamps: number
  /** How strongly the brightest parts of the coat glow by themselves. */
  embers: number
}

export const LACQUERED: HullFinish = { roughness: 1, metalness: 0.15, shine: 1, relief: 0.8, contrast: 1, wear: 0.7, bare: '#b9b6ae', grime: 1, lamps: 2.4, embers: 0 }
export const MACHINED: HullFinish = { roughness: 1, metalness: 1, shine: 1.15, relief: 1, contrast: 1.5, wear: 0.6, bare: '#c9c7c0', grime: 1, lamps: 2.4, embers: 0 }

const TILES_PER_DETAIL = DETAIL_TILE / HULL_TILE

/**
 * The skin of a big ship. The tile brings panels, rivets and windows, the coat brings the
 * colors, and every corner of the geometry knows its swatch, its scuffs and its shade.
 */
export function createHullMaterial({ relief, matter }: HullMaps, coat: Coat, finish: HullFinish, mirror: Texture): MeshStandardMaterial {
  relief.channel = 1
  relief.repeat.setScalar(TILES_PER_DETAIL)
  const material = new MeshStandardMaterial({
    vertexColors: true,
    normalMap: relief,
    normalScale: new Vector2(finish.relief, finish.relief),
    roughness: finish.roughness,
    metalness: finish.metalness,
    envMap: mirror,
    envMapIntensity: finish.shine,
  })
  const uniforms = {
    tMatter: { value: matter },
    tCoat: { value: coat },
    uBare: { value: new Color(finish.bare) },
    uWear: { value: finish.wear },
    uGrime: { value: finish.grime },
    uContrast: { value: finish.contrast },
    uLamps: { value: finish.lamps },
    uEmbers: { value: finish.embers },
    ...HAZE,
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFinish;\nattribute float aSwatch;\nvarying vec2 vFinish;\nvarying vec3 vRay;\nflat varying float vSwatch;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = aFinish;\nvSwatch = aSwatch;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        precision highp sampler2DArray;
        uniform sampler2D tMatter;
        uniform sampler2DArray tCoat;
        uniform vec3 uBare;
        uniform float uWear, uGrime, uContrast, uLamps, uEmbers;
        varying vec2 vFinish;
        varying vec3 vRay;
        flat varying float vSwatch;
        ${HAZE_FUNCTION}`,
      )
      .replace(
        '#include <color_fragment>',
        `vec4 relief = texture2D(normalMap, vNormalMapUv);
        vec4 matter = texture2D(tMatter, vNormalMapUv);
        // Edges are scraped here and there, never all around a plate.
        float patchy = texture2D(tMatter, vNormalMapUv * 0.31 + 0.37).r * 0.7 + texture2D(tMatter, vNormalMapUv * 2.3).g * 0.5;
        float bare = smoothstep(0.0, 0.22, vFinish.x * uWear - patchy) * 0.75;
        float shade = relief.b * mix(0.35, 1.0, smoothstep(0.0, 0.7, vFinish.y));
        vec3 coat = texture(tCoat, vec3(vNormalMapUv, vSwatch)).rgb;
        diffuseColor.rgb = coat * vColor.rgb * max(0.06, 1.0 + (matter.r - 0.5) * 1.7 * uContrast);
        diffuseColor.rgb *= mix(1.0, 0.45 + 0.55 * smoothstep(0.15, 0.9, relief.b), uGrime);
        diffuseColor.rgb = mix(diffuseColor.rgb, uBare * (0.55 + 0.6 * matter.r), max(bare, matter.b * 0.35 * step(vSwatch, 2.5)));`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness * (0.18 + matter.g * 0.72), 0.34, bare), 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(metalness, max(bare, matter.b * 0.9));')
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 lean = vec3((relief.rg * 2.0 - 1.0) * normalScale, 1.0);
        normal = normalize(tbn * normalize(lean));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance += mix(vec3(0.42, 0.78, 1.0), vec3(1.0, 0.70, 0.38), smoothstep(0.55, 0.7, matter.a)) * smoothstep(0.3, 0.5, matter.a) * uLamps;
        totalEmissiveRadiance += coat * smoothstep(0.25, 0.9, max(coat.r, max(coat.g, coat.b))) * (1.0 - bare) * uEmbers;`,
      )
      .replace(
        '#include <aomap_fragment>',
        `reflectedLight.indirectDiffuse *= shade;
        reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), shade, material.roughness);
        reflectedLight.directDiffuse *= mix(0.55, 1.0, relief.b) * ripplesAt(vRay);
        reflectedLight.directSpecular *= mix(0.3, 1.0, relief.b);
        // Whole plates would turn into white patches against the star. Small glints are not affected.
        reflectedLight.directSpecular /= 1.0 + 0.4 * max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g);`,
      )
      .replace('#include <opaque_fragment>', 'outgoingLight = inHaze(outgoingLight, vRay);\n#include <opaque_fragment>')
  }
  material.customProgramCacheKey = () => 'hull'
  return material
}
