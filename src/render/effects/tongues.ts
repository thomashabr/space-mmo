/**
 * Fire on a sheet that lies behind a feather. `spot.x` runs from -1 to 1 across the sheet and
 * `spot.y` from 0 to 1 along it. `burn` 0 is no fire at all, 1 the usual one. Needs `uTime` and `uNoise`.
 */
export const TONGUES = /* glsl */ `
  vec3 tongues(vec2 spot, float seed, float burn) {
    float along = spot.y;
    float slow = texture2D(uNoise, vec2(spot.x * 0.62 + seed, along - uTime * 0.36)).r;
    float fast = texture2D(uNoise, vec2(spot.x * 1.7 - seed, along * 2.3 - uTime * 0.95)).r;
    float licks = slow * 0.62 + fast * 0.38 - 0.5;
    // Follows the outline of the feather and thins out behind its tip.
    float reach = mix(0.34, 0.74, smoothstep(0.0, 0.55, along)) * (1.0 - smoothstep(0.62, 1.0, along) * 0.9);
    float body = 1.0 - abs(spot.x) / max(reach, 0.02);
    float heat = body * 0.6 + licks * 3.4 - along * 0.3 + (burn - 1.0) * 0.7;
    float fire = smoothstep(0.02, 0.62, heat) * (1.0 - smoothstep(0.86, 1.0, along)) * smoothstep(0.0, 0.1, along) * smoothstep(1.0, 0.8, abs(spot.x));
    vec3 color = mix(vec3(0.5, 0.03, 0.0), vec3(1.0, 0.17, 0.015), smoothstep(0.1, 0.8, fire));
    color = mix(color, vec3(1.0, 0.5, 0.14), smoothstep(0.75, 1.7, heat));
    return color * fire * (0.3 + 0.7 * fire) * min(burn, 1.6);
  }`
