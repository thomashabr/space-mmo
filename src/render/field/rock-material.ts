import { Color, MeshStandardMaterial, type Texture } from 'three'
import type { PlaceLook } from '../../content/looks.ts'
import type { StoneKind } from '../../sim/types.ts'
import { NOISE } from '../glsl.ts'
import { HAZE, HAZE_FUNCTION } from '../haze.ts'
import { SKIN_FUNCTIONS, SKINS } from './rock-skins.ts'

/** Every rock tumbles on the graphics card. The processor only says where it is. */
export const TUMBLE = /* glsl */ `
vec3 turn(vec3 v, vec4 spin) {
  return v * cos(spin.w) + cross(spin.xyz, v) * sin(spin.w) + spin.xyz * dot(spin.xyz, v) * (1.0 - cos(spin.w));
}
`

/** Meters covered by one tile of stone, up close and from afar. */
const TILE = 34
const BROAD_TILE = 190

const VERTEX_HEAD = /* glsl */ `
attribute vec4 aSphere;
attribute vec4 aSpin;
attribute vec4 aLook;
attribute float aDeep;
uniform float uTime;
varying vec3 vRock;
varying vec4 vShape;
varying vec3 vFacing;
varying vec3 vRay;
flat out vec4 vSpin;
flat out vec4 vLook;
${TUMBLE}
`

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D uStone;
uniform vec3 uLight, uDark, uOre;
uniform float uGloss, uTime;
uniform int uKind;
varying vec3 vRock;
varying vec4 vShape;
varying vec3 vFacing;
varying vec3 vRay;
flat in vec4 vSpin;
flat in vec4 vLook;
${NOISE}
${TUMBLE}
${HAZE_FUNCTION}
${SKIN_FUNCTIONS}
// Projects the tile from three sides, so stone never stretches or shows a seam.
vec4 stoneAt(vec3 p, vec3 sides, out vec3 slope) {
  vec4 x = texture2D(uStone, p.zy);
  vec4 y = texture2D(uStone, p.xz);
  vec4 z = texture2D(uStone, p.xy);
  vec2 sx = x.rg * 2.0 - 1.0;
  vec2 sy = y.rg * 2.0 - 1.0;
  vec2 sz = z.rg * 2.0 - 1.0;
  slope = vec3(0.0, sx.y, sx.x) * sides.x + vec3(sy.x, 0.0, sy.y) * sides.y + vec3(sz.x, sz.y, 0.0) * sides.z;
  return x * sides.x + y * sides.y + z * sides.z;
}
`

const STONE = /* glsl */ `
vec3 facing = normalize(vFacing);
vec3 sides = pow(abs(facing), vec3(5.0));
sides /= sides.x + sides.y + sides.z;
vec3 fineSlope, broadSlope;
vec4 fine = stoneAt(vRock / ${TILE.toFixed(1)} + vLook.z * 7.0, sides, fineSlope);
vec4 broad = stoneAt(vRock / ${BROAD_TILE.toFixed(1)} + vLook.z * 3.0, sides, broadSlope);
float open = fine.b * 0.55 + broad.b * 0.45;
float shade = clamp(broad.a * 0.75 + fine.a * 0.45 + open * 0.5 - 0.42 + vLook.z * 0.2 - 0.1, 0.0, 1.0);
Skin skin = Skin(mix(uDark, uLight, shade) * mix(0.35, 1.08, smoothstep(0.15, 0.75, open)), 0.0, uGloss, 1.0, vec3(0.0));
if (vLook.y > 0.0) skin.ore = veinsOf(vRock, vLook.z, fine.a);
if (uKind == ${SKINS.seeds}) dressSeed(skin, vShape.xyz, vShape.w, vLook.z);
else if (uKind == ${SKINS.corals}) dressCoral(skin, vShape.xyz, vShape.w, vLook.z);
else if (uKind == ${SKINS.shards}) dressShard(skin, vShape.xyz, vShape.w, vLook.z, uOre * vec3(0.1, 0.13, 0.27));
else if (uKind == ${SKINS.cubes}) dressCube(skin, vShape.xyz, vShape.w, vLook.z);
float vein = skin.ore * vLook.y;
diffuseColor.rgb = mix(skin.color, uOre * 0.5, clamp(vein * 1.4, 0.0, 1.0));
`

/** Stone, ice or lava rock, depending on the place. Follows the size of each rock, so grain is equally fine on all of them. */
export class RockMaterial extends MeshStandardMaterial {
  readonly shared: {
    uTime: { value: number }
    uStone: { value: Texture }
    uLight: { value: Color }
    uDark: { value: Color }
    uOre: { value: Color }
    uGloss: { value: number }
    uKind: { value: number }
  }

  constructor(stone: Texture) {
    super({ roughness: 1, metalness: 0 })
    this.shared = {
      uTime: { value: 0 },
      uStone: { value: stone },
      uLight: { value: new Color() },
      uDark: { value: new Color() },
      uOre: { value: new Color() },
      uGloss: { value: 0 },
      uKind: { value: 0 },
    }
    this.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.shared, HAZE)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
        .replace(
          '#include <beginnormal_vertex>',
          `vec4 spin = vec4(aSpin.xyz, aLook.x + aSpin.w * uTime);
          vec3 objectNormal = turn(normal, spin);`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = aSphere.xyz + turn(position, spin) * aSphere.w;
          vRock = position * aSphere.w;
          vShape = vec4(position, aDeep);
          vFacing = normal;
          vSpin = spin;
          vLook = aLook;`,
        )
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
        .replace('#include <color_fragment>', STONE)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(mix(0.98, 0.34 + 0.4 * fine.a, skin.gloss), 0.08);')
        .replace(
          '#include <normal_fragment_maps>',
          `vec3 bumped = facing - (fineSlope * 0.85 + broadSlope * 0.9) * skin.broken - skin.slope;
          normal = normalize(mat3(viewMatrix) * turn(normalize(bumped), vSpin));`,
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uOre * vein * (0.75 + 0.25 * sin(uTime * 1.6 + vLook.x));')
        // Hollows see less of the sky.
        .replace('#include <aomap_fragment>', 'open = mix(0.8, open, skin.broken);\nreflectedLight.indirectDiffuse *= open;\nreflectedLight.directDiffuse *= mix(0.55, 1.0, smoothstep(0.2, 0.6, open)) * ripplesAt(vRay);')
        .replace('#include <opaque_fragment>', 'outgoingLight = inHaze(outgoingLight, vRay);\n#include <opaque_fragment>')
    }
    this.customProgramCacheKey = () => 'rock'
  }

  dressAs({ rock }: PlaceLook, ore: string, kind: StoneKind): void {
    this.shared.uKind.value = SKINS[kind]
    this.shared.uLight.value.set(rock.light)
    this.shared.uDark.value.set(rock.dark)
    this.shared.uGloss.value = rock.gloss
    this.shared.uOre.value.set(ore)
  }
}
