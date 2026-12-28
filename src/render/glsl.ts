/**
 * Gradient noise on an integer hash. The common sine-based hash shows visible
 * patterns on phone GPUs, which compute sine less precisely.
 */
export const NOISE = /* glsl */ `
uvec3 hashCell(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 cellVector(ivec3 cell) {
  return vec3(hashCell(uvec3(cell + 32768))) / 2147483647.5 - 1.0;
}
float noise(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define CORNER(o) dot(cellVector(i + ivec3(o)), f - vec3(o))
  return mix(
    mix(mix(CORNER(ivec3(0,0,0)), CORNER(ivec3(1,0,0)), u.x),
        mix(CORNER(ivec3(0,1,0)), CORNER(ivec3(1,1,0)), u.x), u.y),
    mix(mix(CORNER(ivec3(0,0,1)), CORNER(ivec3(1,0,1)), u.x),
        mix(CORNER(ivec3(0,1,1)), CORNER(ivec3(1,1,1)), u.x), u.y),
    u.z);
}
float fbm(vec3 p, int octaves) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < octaves; i++) {
    sum += amplitude * noise(p);
    p = p * 2.03 + 19.7;
    amplitude *= 0.5;
  }
  return sum;
}
`

/** Breaks up the steps between the few dark tones a screen has. Expects a finished screen color. */
const DITHER = /* glsl */ `
gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
`

/** Lets hand-written shaders follow the renderer's tone mapping and color space. */
export const OUTPUT = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
#ifdef TONE_MAPPING
${DITHER}
#endif
`
