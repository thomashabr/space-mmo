import type { StoneKind } from '../../sim/types.ts'

/** Numbers by which the shader knows the kinds. */
export const SKINS: Record<StoneKind, number> = { lumps: 0, seeds: 1, corals: 2, shards: 3, cubes: 4 }

/**
 * What each kind of rock looks like besides being made of stone. All skins start with
 * plain stone and change it. `at` is a point in the axes of the rock, about one long,
 * `deep` says how far it lies in a hollow and `tint` is different for every rock.
 */
export const SKIN_FUNCTIONS = /* glsl */ `
struct Skin {
  vec3 color;
  /** Where ore shows, if there is any. */
  float ore;
  float gloss;
  /** How much of the relief of broken stone is left. */
  float broken;
  /** Slopes of a relief of its own. */
  vec3 slope;
};

// Ore runs through most rocks in veins and shows more where the surface is broken.
float veinsOf(vec3 place, float tint, float broken) {
  vec3 q = place * 0.055 + tint * 40.0;
  float path = abs(noise(q + noise(q * 2.3) * 0.7));
  float patches = smoothstep(-0.15, 0.4, noise(q * 0.45 + 9.0));
  return (1.0 - smoothstep(0.015, 0.075, path)) * patches * (0.35 + 0.65 * broken);
}

// Stripes from end to end, the way sunflowers paint their seeds. Nectar drips out where a husk has burst.
void dressSeed(inout Skin skin, vec3 at, float deep, float tint) {
  float angle = atan(at.z * 1.5, at.x);
  float wander = noise(vec3(at.xz * 2.4, at.y * 1.3 + tint * 20.0));
  float stripes = smoothstep(-0.25, 0.3, sin(angle * 9.0 + wander * 3.4 + tint * 6.0) + wander * 0.5);
  float ends = smoothstep(0.62, 1.0, abs(at.y));
  skin.color *= mix(0.3, 1.3, stripes * (1.0 - ends * 0.55));
  skin.color *= 1.0 - deep * 0.55;
  skin.ore = max(skin.ore * 0.8, smoothstep(0.3, 0.95, deep) * 1.2);
}

// Covered with thousands of small cups, each of them once a home. Tips stay bright, and pearls grow in the hollows.
void dressCoral(inout Skin skin, vec3 at, float deep, float tint) {
  float tips = 1.0 - smoothstep(0.0, 0.6, deep);
  // Every colony has a color of its own.
  vec3 hue = mix(vec3(1.1, 0.86, 0.78), vec3(0.86, 0.8, 1.22), smoothstep(0.35, 0.65, fract(tint * 5.3)));
  hue = mix(hue, vec3(1.16, 1.06, 0.66), step(0.8, fract(tint * 11.7)));
  float patches = 0.5 + 0.5 * noise(at * 2.6 + tint * 30.0);
  skin.color = mix(uDark, uLight, tips * (0.55 + 0.6 * patches)) * hue;
  skin.broken = 0.3;

  vec3 p = at * 13.0;
  ivec3 cell = ivec3(floor(p));
  vec3 closest = vec3(9.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 c = cell + ivec3(x, y, z);
    vec3 away = p - vec3(c) - 0.5 - cellVector(c) * 0.36;
    if (dot(away, away) < dot(closest, closest)) closest = away;
  }
  float d = length(closest);
  float seen = 1.0 - smoothstep(0.12, 0.45, length(fwidth(p)));
  float lip = exp(-pow((d - 0.36) * 9.0, 2.0)) * seen;
  float cup = (1.0 - smoothstep(0.16, 0.34, d)) * seen;
  skin.color *= (1.0 + lip * 0.6) * (1.0 - cup * 0.72);
  skin.slope = closest / max(d, 0.05) * (0.36 - d) * lip * 9.0;
  skin.gloss = mix(0.85, skin.gloss * 0.6, tips);

  // Pearls only grow where a hollow is deep enough, and there they lie close together.
  float pearl = (1.0 - smoothstep(0.3, 0.42, d)) * smoothstep(0.3, 0.62, deep);
  skin.ore = max(pearl, smoothstep(0.55, 1.0, deep) * 0.35);
}

float inkLine(float at, float half_, float soft) {
  return 1.0 - smoothstep(half_, half_ + soft, abs(at));
}
// The pattern around a plate, seen from its middle.
float ornament(vec2 p, float soft) {
  float r = length(p);
  float a = atan(p.y, p.x) / 6.2831853;
  float ink = inkLine(r - 1.02, 0.01, soft) + inkLine(r - 1.09, 0.028, soft) + inkLine(r - 1.88, 0.01, soft);
  ink += inkLine(r - 2.44, 0.01, soft) + inkLine(r - 2.52, 0.03, soft) + inkLine(r - 3.32, 0.012, soft) + smoothstep(3.42, 3.42 + soft, r);
  if (r < 0.97) {
    // A flower in the middle
    float petal = 0.5 + 0.34 * abs(cos(a * 6.2831853 * 4.0));
    ink += inkLine(r - petal, 0.022, soft) + inkLine(r - petal * 0.62, 0.012, soft) + inkLine(r, 0.12, soft);
  } else if (r > 1.14 && r < 1.84) {
    float t = fract(a * 20.0) - 0.5;
    float s = (r - 1.14) / 0.7;
    float wide = 0.4 * sqrt(max(sin(3.14159 * pow(s, 0.72)), 0.0));
    float unit = 6.2831853 / 20.0 * r;
    ink += inkLine((abs(t) - wide) * unit, 0.018, soft) + inkLine(t * unit, 0.008, soft) * step(s, 0.8);
    // Leaves inside the leaf
    ink += inkLine((fract(s * 5.0 - abs(t) * 2.6) - 0.5) * 0.14, 0.01, soft) * step(abs(t), wide * 0.8);
    ink += inkLine(length(vec2((0.5 - abs(t)) * unit, r - 1.72)), 0.045, soft);
  } else if (r > 1.92 && r < 2.4) {
    vec2 q = vec2(a * 60.0, (r - 1.92) / 0.24);
    float cell = 0.115;
    ink += inkLine((fract(q.x + q.y) - 0.5) * cell, 0.009, soft) + inkLine((fract(q.x - q.y) - 0.5) * cell, 0.009, soft);
    ink += inkLine(length((fract(vec2(q.x, q.y)) - 0.5) * vec2(0.22, 0.24)), 0.03, soft);
  } else if (r > 2.58 && r < 3.3) {
    float row = floor((r - 2.58) / 0.12);
    vec2 q = vec2(fract(a * 72.0 + 0.5 * mod(row, 2.0)) - 0.5, fract((r - 2.58) / 0.12));
    ink += inkLine((length(q * vec2(1.0, 0.86)) - 0.62) * 0.22, 0.01, soft) + inkLine((length(q * vec2(1.0, 0.86)) - 0.34) * 0.22, 0.007, soft);
  }
  return clamp(ink, 0.0, 1.0);
}
// Every shard comes from another part of a plate the size of a town. Only its front was glazed and painted.
void dressShard(inout Skin skin, vec3 at, float deep, float tint, vec3 ink) {
  float front = 1.0 - smoothstep(0.02, 0.2, deep);
  float turn = tint * 44.0;
  vec2 p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * at.xz + vec2(0.5 + fract(tint * 7.3) * 2.1, 0.0);
  float pixel = length(fwidth(p));
  float painted = mix(ornament(p, pixel + 0.004), 0.3, smoothstep(0.03, 0.14, pixel)) * front;
  // The brush held more color in some places than in others.
  float wash = 0.86 + 0.3 * noise(vec3(p * 2.3, tint * 9.0));
  vec3 glaze = mix(skin.color, uLight, 0.75);
  vec3 bisque = skin.color * vec3(0.92, 0.84, 0.74);
  skin.color = mix(bisque, mix(glaze, ink, painted * wash), front);
  skin.ore = painted * wash;
  skin.gloss = mix(0.05, 1.25, front);
  skin.broken = mix(0.6, 0.1, front);
}

// Sugar glitters, and what was mixed into it lies at the bottom of each staircase.
void dressCube(inout Skin skin, vec3 at, float deep, float tint) {
  vec3 p = at * 70.0 + tint * 50.0;
  float seen = 1.0 - smoothstep(0.3, 1.0, length(fwidth(p)));
  vec3 grain = cellVector(ivec3(floor(p))) * seen;
  float layers = noise(at * vec3(1.5, 9.0, 1.5) + tint * 30.0);
  skin.color = mix(uDark, uLight, 0.86 + 0.24 * layers + 0.1 * grain.x) * mix(vec3(1.0), vec3(0.62, 0.7, 0.86), deep);
  skin.slope = grain * 0.22;
  skin.gloss = 0.5 + step(0.86, grain.y) * 0.75;
  skin.broken = 0.0;
  skin.ore = smoothstep(0.36, 0.4, deep) * (0.75 + 0.25 * layers);
}
`
