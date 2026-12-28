import { type CubeTexture, Vector3, Vector4 } from 'three'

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
}

/** Expects the way from the eye to the surface along world axes, in meters. */
export const HAZE_FUNCTION = /* glsl */ `
uniform samplerCube tHaze;
uniform vec4 uHaze, uHazeSun;
uniform vec3 uHazeLight;
float hazeAt(float far) { return uHaze.w * (1.0 - exp(-pow(far * uHaze.x, uHaze.y))); }
vec3 hazeColor(vec3 way) {
  float near = max(dot(way, uHazeSun.xyz), 0.0);
  return texture(tHaze, way).rgb * uHaze.z + uHazeLight * uHazeSun.w * (pow(near, 6.0) * 0.12 + pow(near, 48.0) * 0.3);
}
vec3 inHaze(vec3 color, vec3 ray) {
  float far = length(ray);
  return mix(color, hazeColor(ray / far), hazeAt(far));
}
`
