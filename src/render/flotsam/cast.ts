import { BufferAttribute, type BufferGeometry, Color, type MeshStandardMaterial, Vector4 } from 'three'
import { NOISE } from '../glsl.ts'
import type { CoatColors } from '../ships/finish/coat.ts'
import { createSurface } from './surface.ts'

// Things that were poured, carved or forged in one piece. They have no plates and no
// rivets, but they show their age in every corner that nobody has polished for a while.

export interface CastFinish {
  /** The first one gives way to the color of the thing itself. */
  colors: CoatColors
  /** What grows where nobody polishes, and how much of it, from 0 to 1. */
  patina: string
  age: number
  metalness: number
  roughness: number
  /** Strength of reflections. */
  shine: number
  /** Depth of the dents in meters. */
  dents: number
  /** How many times larger than something that fits into a hold. Clouds and dents grow with it. */
  scale?: number
}

/** Whoever flies along a giant expects something to look at right in front of the window. */
const CLOSE_UP = /* glsl */ `
  float near = 1.0 - smoothstep(0.2, 0.8, length(fwidth(vSpot)) * 0.4);
  grain += (noise(vSpot * 0.42) * 0.7 + noise(vSpot * 1.3) * 0.5) * near;`

/** Swatch, scuffs and shade of every corner in the order that the shader below expects. */
export function castSheets(shape: BufferGeometry): BufferAttribute {
  const swatch = shape.getAttribute('aSwatch')
  const finish = shape.getAttribute('aFinish')
  const sheets = new Float32Array(swatch.count * 4)
  for (let i = 0; i < swatch.count; i++) sheets.set([swatch.getX(i), finish.getX(i), finish.getY(i), 0], i * 4)
  return new BufferAttribute(sheets, 4)
}

/** Copies bring their color along, and everything else has one in every corner. */
export const createCast = ({ colors, patina, age, metalness, roughness, shine, dents, scale = 1 }: CastFinish, vertexColors = false): MeshStandardMaterial =>
  createSurface(
    {
      name: scale > 1 ? 'giant cast' : 'cast',
      uniforms: {
        uColors: { value: colors.map((color) => new Color(color)) },
        uPatina: { value: new Color(patina) },
        uCast: { value: new Vector4(age, metalness, roughness, dents) },
        uScale: { value: scale },
      },
      tools: `uniform vec3 uColors[4];\nuniform vec3 uPatina;\nuniform vec4 uCast;\nuniform float uScale;\n${NOISE}`,
      skin: /* glsl */ `
        float open_ = vSheet.z;
        vec3 base = vSheet.x < 0.5 ? tint : uColors[int(vSheet.x + 0.5)];
        vec3 spot = vSpot / uScale + vLife.x * 90.0;
        float cloud = fbm(spot * 0.24, 4);
        float grain = noise(spot * 2.7);${scale > 1 ? CLOSE_UP : ''}
        // It has never rained out here, but age runs down all the same.
        float streaks = noise(vec3(spot.x * 1.1, spot.y * 0.1, spot.z * 1.1));
        float grown = smoothstep(0.42, 0.95, (1.0 - open_) * 0.7 + cloud * 1.1 + streaks * 0.45 + uCast.x * 0.62) * step(0.01, uCast.x);
        float polished = smoothstep(0.12, 0.55, vSheet.y + cloud * 0.3) * (1.0 - grown * 0.6);
        tone = base * (0.92 + cloud * 0.55 + grain * 0.1);
        tone = mix(tone, uPatina * (0.9 + cloud * 0.8 + grain * 0.25), grown * 0.88);
        tone = mix(tone, base * 1.12 + 0.05, polished * 0.8);
        metal = uCast.y * (1.0 - grown * 0.85);
        rough = mix(uCast.z * (1.0 + cloud * 0.9 + grain * 0.15), 0.88, grown);
        rough = clamp(mix(rough, uCast.z * 0.6, polished), 0.06, 1.0);
        bump = (cloud * 0.8 + grain * 0.05 + grown * 0.04) * uCast.w;
        shade = mix(0.3, 1.0, smoothstep(0.0, 0.7, open_));`,
    },
    { envMapIntensity: shine, vertexColors },
  )
