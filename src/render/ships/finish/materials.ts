import { type Color, MeshBasicMaterial, MeshStandardMaterial, type Texture } from 'three'
import { HAZE, HAZE_FUNCTION } from '../../haze.ts'

/** Tinted glass. Reflections stay fully visible even where the glass itself is clear. */
export function createGlass(mirror: Texture | null = null): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: '#0b1a20',
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    envMap: mirror,
    envMapIntensity: 1.6,
  })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'diffuseColor.a = clamp(diffuseColor.a + dot(totalSpecular, vec3(0.6)), 0.0, 1.0);\n#include <opaque_fragment>',
    )
  }
  return material
}

/**
 * Lamps, windows and fire. Values above one bloom on desktop and simply burn out to white
 * on phones. Parts may dim it by their own color. Light gets farther through haze than hulls do.
 */
export function createGlow(color: Color, strength: number): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color: color.clone().multiplyScalar(strength), vertexColors: true })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, HAZE)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRay;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRay;\n${HAZE_FUNCTION}`)
      .replace('#include <opaque_fragment>', 'outgoingLight = inHaze(outgoingLight, vRay * 0.55);\n#include <opaque_fragment>')
  }
  material.customProgramCacheKey = () => 'glow'
  return material
}
