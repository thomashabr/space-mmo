import { type CubeTexture, type Texture, Vector2, Vector3, Vector4 } from 'three'

// Space around the clouds is never quite clear. Whatever is far away takes on the color
// of the sky behind it, and that is what makes a place look kilometers deep.

/** One set for everything that is drawn, so a jump into another system changes all of it at once. */
export const HAZE = {
  tHaze: { value: null as CubeTexture | null },
  /** Density per meter, how suddenly it sets in, brightness, and the most it may cover. */
  uHaze: { value: new Vector4(0, 1, 1, 0) },
  /** Where the star shines from, and how much the haze glows around it. */
  uHazeSun: { value: new Vector4(0, 0, 1, 0.4) },
  uHazeLight: { value: new Vector3(1, 1, 1) },
  /** A net of light that waves far above throw on everything, how strong it is and the seconds it has been moving. */
  tRipples: { value: null as Texture | null },
  uRipples: { value: new Vector2(0, 0) },
  /** Where the camera is, in meters. */
  uLens: { value: new Vector3() },
}

/** Meters covered by one tile of the net. */
const RIPPLE_TILE = 300

/** Expects the way from the eye to the surface along world axes, in meters. */
export const HAZE_FUNCTION = /* glsl */ `
uniform samplerCube tHaze;
uniform sampler2D tRipples;
uniform vec4 uHaze, uHazeSun;
uniform vec3 uHazeLight, uLens;
uniform vec2 uRipples;
float hazeAt(float far) { return uHaze.w * (1.0 - exp(-pow(far * uHaze.x, uHaze.y))); }
vec3 hazeColor(vec3 way) {
  float near = max(dot(way, uHazeSun.xyz), 0.0);
  return texture(tHaze, way).rgb * uHaze.z + uHazeLight * uHazeSun.w * (pow(near, 6.0) * 0.12 + pow(near, 48.0) * 0.3);
}
vec3 inHaze(vec3 color, vec3 ray) {
  float far = length(ray);
  return mix(color, hazeColor(ray / far), hazeAt(far));
}
// What the light of the star has to be multiplied by. On average that is one.
float ripplesAt(vec3 ray) {
  if (uRipples.x == 0.0) return 1.0;
  vec3 at = uLens + ray;
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), uHazeSun.xyz));
  vec2 q = vec2(dot(at, east), dot(at, cross(uHazeSun.xyz, east))) / ${RIPPLE_TILE.toFixed(1)};
  float one = texture(tRipples, q + uRipples.y * vec2(0.013, 0.007)).r;
  float two = texture(tRipples, mat2(0.8, 0.6, -0.6, 0.8) * q * 1.27 - uRipples.y * vec2(0.009, 0.012)).r;
  return max(1.0 + uRipples.x * (min(one, two) * 5.0 - 1.0), 0.0);
}
`
