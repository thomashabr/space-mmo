import type { SurfaceKind } from '../../content/looks.ts'
import { NOISE } from '../glsl.ts'

// Five painters, one for every kind of planet. Each fills a `Surface` for a point
// on a unit sphere. They are slow and only run while the planet's maps are painted.

const TOOLS = /* glsl */ `
struct Surface {
  vec3 color;
  /** Clouds above the ground. */
  float cover;
  float height;
  /** Water and ice that mirror the star. */
  float gloss;
  /** Lava or cities. */
  float glow;
};
uniform vec3 uPalette[8];
uniform float uSeed;
${NOISE}
vec3 warpOf(vec3 p, float shift) {
  return vec3(fbm(p + shift, 4), fbm(p + shift + 31.0, 4), fbm(p + shift + 67.0, 4));
}
// Sharp crests with smooth slopes, the way mountains erode.
float ridged(vec3 p, int octaves) {
  float sum = 0.0;
  float amplitude = 0.5;
  float weight = 1.0;
  for (int i = 0; i < octaves; i++) {
    float ridge = clamp(1.0 - abs(noise(p)) * 1.7, 0.0, 1.0);
    ridge *= ridge;
    sum += ridge * amplitude * weight;
    weight = clamp(ridge * 1.9, 0.0, 1.0);
    p = p * 2.07 + 13.1;
    amplitude *= 0.5;
  }
  return sum;
}
// Bowls below zero with raised rims.
float craters(vec3 p, float share) {
  ivec3 cell = ivec3(floor(p));
  float height = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 c = cell + ivec3(x, y, z);
    vec3 dice = cellVector(c) * 0.5 + 0.5;
    if (fract(dice.z * 7.31) > share) continue;
    float size = mix(0.14, 0.5, dice.x * dice.x);
    float d = distance(p, vec3(c) + 0.25 + dice.yzx * 0.5) / size;
    if (d > 1.7) continue;
    float bowl = d < 1.0 ? (d * d - 1.0) * 0.75 : 0.0;
    float rim = exp(-pow((d - 1.0) * 5.0, 2.0)) * 0.42;
    height += (bowl + rim) * size * 2.0;
  }
  return height;
}
// Distances to the closest and to the second closest seed. Their difference draws the seams between plates.
vec2 plates(vec3 p) {
  ivec3 cell = ivec3(floor(p));
  vec3 f = fract(p);
  vec2 best = vec2(9.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 seed = vec3(x, y, z) + cellVector(cell + ivec3(x, y, z)) * 0.42 + 0.5 - f;
    float d = dot(seed, seed);
    if (d < best.x) best = vec2(d, best.x);
    else if (d < best.y) best.y = d;
  }
  return sqrt(best);
}
// Rotates everything around a point, strongest in the middle, the way a storm would.
vec3 swirl(vec3 p, vec3 center, float radius, float turns) {
  float reach = 1.0 - smoothstep(0.0, radius, distance(p, center));
  float angle = reach * reach * turns;
  return p * cos(angle) + cross(center, p) * sin(angle) + center * dot(center, p) * (1.0 - cos(angle));
}
`

/** 0 deep sea, 1 shallows, 2 forest, 3 steppe, 4 sand, 5 rock, 6 snow, 7 clouds */
const LIVING = /* glsl */ `
void paint(vec3 p, out Surface s) {
  vec3 warp = warpOf(p * 1.7, uSeed);
  float land = fbm(p * 1.25 + warp * 1.15 + uSeed, 9) * 1.5 - 0.05;
  float shore = smoothstep(0.0, 0.012, land);
  float peaks = ridged(p * 5.0 + warp * 2.2, 7);
  float high = max(land, 0.0) + peaks * peaks * smoothstep(0.02, 0.28, land) * 0.75;
  float latitude = abs(p.y);

  float fine = fbm(p * 14.0 + warp * 3.0, 5);
  float dry = fbm(p * 2.1 + warp * 1.3 + 90.0, 5) * 1.1 + 0.34 * (1.0 - smoothstep(0.0, 0.3, abs(latitude - 0.36))) - 0.1;
  vec3 ground = mix(uPalette[2], uPalette[3], smoothstep(-0.22, 0.2, dry + fine * 0.5));
  ground = mix(ground, uPalette[4], smoothstep(0.08, 0.36, dry + fine * 0.3));
  ground = mix(ground, uPalette[5], smoothstep(0.2, 0.55, high));
  ground *= 1.0 + fine * 0.5;
  vec3 sea = mix(uPalette[1], uPalette[0], smoothstep(0.0, 0.13, -land + fine * 0.02));
  float cold = smoothstep(0.83, 0.88, latitude + fbm(p * 5.0 + 7.0, 6) * 0.14 + max(land, 0.0) * 0.12);
  cold = max(cold, smoothstep(0.62, 0.8, high + latitude * 0.3) * shore);
  s.color = mix(mix(sea, ground, shore), uPalette[6], cold);
  s.height = high * 0.55 + cold * 0.05;
  s.gloss = (1.0 - shore) * (1.0 - cold);

  vec3 ragged = p + warpOf(p * 7.0, 300.0) * 0.035;
  vec3 q = swirl(ragged, normalize(vec3(0.5, 0.42, 0.75)), 0.36, 4.2);
  q = swirl(q, normalize(vec3(-0.8, -0.45, 0.35)), 0.34, -4.0);
  q = swirl(q, normalize(vec3(0.1, -0.5, -0.85)), 0.28, -3.8);
  q = swirl(q, normalize(vec3(-0.35, 0.55, -0.7)), 0.32, 4.0);
  vec3 stream = warpOf(q * vec3(1.8, 2.8, 1.8), 140.0);
  float thick = fbm(q * vec3(2.6, 4.4, 2.6) + stream * 2.6 + 11.0, 9);
  float wisps = fbm(q * vec3(8.0, 14.0, 8.0) + stream * 6.0 + 41.0, 8);
  // Fields of small separate clouds, as over warm seas.
  float flocks = smoothstep(0.05, 0.5, fbm(q * 34.0 + stream * 6.0, 6) + wisps * 0.7);
  float belts = 0.09 * cos(p.y * 15.0) - 0.05;
  s.cover = smoothstep(-0.02, 0.4, thick + belts + wisps * 0.3) * (0.7 + 0.6 * wisps);
  s.cover = clamp(s.cover + flocks * smoothstep(-0.25, 0.1, thick + belts) * 0.55, 0.0, 1.0);

  // People settle along coasts and leave mountains and ice alone.
  float crowd = smoothstep(-0.12, 0.3, fbm(p * 3.4 + 200.0, 5)) * (0.35 + exp(-land * 26.0)) * shore * (1.0 - cold);
  crowd *= 1.0 - smoothstep(0.3, 0.5, high);
  float lamps = smoothstep(0.06, 0.5, fbm(p * 70.0, 4)) + 0.5 * smoothstep(0.86, 0.97, ridged(p * 26.0 + warp * 4.0, 2) * 1.5);
  s.glow = clamp(crowd * lamps * 1.5, 0.0, 1.0);
}
`

/** 0 pale dust, 1 ochre, 2 rust, 3 basalt, 4 and 5 layers of the canyons, 6 polar cap, 7 dunes */
const DESERT = /* glsl */ `
void paint(vec3 p, out Surface s) {
  vec3 warp = warpOf(p * 1.5, uSeed);
  float fine = fbm(p * 17.0 + warp * 2.0, 6);
  float plains = fbm(p * 1.5 + warp + uSeed, 7);
  float rough = ridged(p * 4.2 + warp * 1.4, 7);
  float pits = craters(p * 4.0, 0.42) * 0.6 + craters(p * 9.5 + 3.0, 0.5) * 0.34 + craters(p * 23.0 + 9.0, 0.6) * 0.16 + craters(p * 55.0, 0.6) * 0.07;

  // One great canyon with side arms, across a third of the planet.
  float off = dot(p, normalize(vec3(0.22, 0.93, 0.3))) + 0.12 + warp.x * 0.2 + fbm(p * 8.0, 6) * 0.09;
  float reach = smoothstep(-0.1, 0.35, dot(p, normalize(vec3(-0.7, 0.0, 0.7))) + fbm(p * 3.0, 3) * 0.3);
  float canyon = (1.0 - smoothstep(0.008, 0.042, abs(off))) * reach;
  float arms = smoothstep(0.62, 0.86, ridged(p * 9.0 + warp * 2.0, 4) * 1.25) * exp(-abs(off) * 9.0) * reach;
  canyon = max(canyon, arms * 0.7);
  s.height = plains * 0.55 + rough * 0.2 * smoothstep(-0.3, 0.3, plains) + pits * 0.42 - canyon * 0.4 + fine * 0.05;

  s.color = mix(uPalette[2], uPalette[1], smoothstep(-0.3, 0.28, plains + fine * 0.6));
  s.color = mix(s.color, uPalette[3], smoothstep(0.02, 0.3, fbm(p * 1.05 + warp * 1.7 + 50.0, 7) + fine * 0.12) * 0.86);
  s.color = mix(s.color, uPalette[0], smoothstep(0.05, 0.5, s.height + fine * 0.4) * 0.5);
  // Dust blown behind the hills.
  float dunes = fbm(vec3(p.x * 5.0, p.y * 24.0, p.z * 5.0) + warp * 4.0, 6);
  s.color = mix(s.color, uPalette[7], smoothstep(0.1, 0.5, dunes) * 0.5);
  float layer = fract(s.height * 17.0 + fine * 0.4);
  s.color = mix(s.color, mix(uPalette[5], uPalette[4], smoothstep(0.35, 0.65, layer)), clamp(canyon * 0.85, 0.0, 1.0));
  s.color *= 1.0 + fine * 0.5;
  float cap = smoothstep(0.9, 0.925, abs(p.y) + fbm(p * 7.0 + 3.0, 6) * 0.09 + (p.y > 0.0 ? 0.0 : -0.03));
  s.color = mix(s.color, uPalette[6], cap);
  s.height += cap * 0.06;
  s.cover = smoothstep(0.25, 0.7, fbm(vec3(p.x * 2.0, p.y * 5.0, p.z * 2.0) + warp * 2.0 + 77.0, 6)) * 0.35;
  s.gloss = 0.0;
  s.glow = 0.0;
}
`

/** 0 crust, 1 ash, 2 ridges, 3 cooled lava, 4 sulfur, 5 plains, 6 frost of ash, 7 deep crust */
const LAVA = /* glsl */ `
void paint(vec3 p, out Surface s) {
  vec3 warp = warpOf(p * 1.8, uSeed);
  float fine = fbm(p * 19.0 + warp * 2.0, 6);
  vec2 large = plates(p * 2.6 + warp * 1.1);
  vec2 small = plates(p * 8.5 + warp * 2.6);
  vec2 tiny = plates(p * 24.0 + warp * 5.0);
  float seam = large.y - large.x;
  float crack = small.y - small.x;
  float vein = tiny.y - tiny.x;
  float heat = smoothstep(-0.16, 0.3, fbm(p * 1.5 + uSeed + 20.0, 5));
  float rough = ridged(p * 5.0 + warp, 7);
  float pits = craters(p * 6.0, 0.4) * 0.4 + craters(p * 17.0, 0.5) * 0.2;

  float lakes = smoothstep(0.2, 0.27, fbm(p * 2.7 + warp * 1.8 + 70.0, 7)) * heat;
  s.glow = exp(-seam * 34.0) * (0.3 + heat * 0.7) + exp(-crack * 30.0) * heat * 0.62 + exp(-vein * 26.0) * heat * heat * 0.3;
  // Rafts of cooled crust drift on the lakes.
  s.glow = max(s.glow, lakes * (0.25 + 0.75 * exp(-vein * 9.0)));
  s.glow = clamp(s.glow * (0.75 + fine * 0.9), 0.0, 1.0);

  s.height = min(seam, 0.32) * 0.7 + min(crack, 0.25) * 0.35 + rough * 0.3 + pits * 0.5 + fine * 0.04 - lakes * 0.12;
  s.color = mix(uPalette[0], uPalette[1], smoothstep(-0.2, 0.35, fbm(p * 3.0 + warp, 6) + fine * 0.4));
  s.color = mix(s.color, uPalette[2], smoothstep(0.42, 0.85, rough + fine * 0.3) * 0.7);
  s.color = mix(s.color, uPalette[4], smoothstep(0.24, 0.5, fbm(p * 4.0 + 130.0, 6)) * 0.5 * (1.0 - heat * 0.6));
  s.color = mix(s.color, uPalette[6], smoothstep(0.3, 0.55, fbm(p * 2.2 + warp + 33.0, 7)) * 0.3);
  s.color = mix(s.color, uPalette[3], clamp(s.glow * 2.0, 0.0, 1.0));
  s.cover = 0.0;
  s.gloss = 0.0;
}
`

/** 0 fresh ice, 1 pale blue, 2 blue shade, 3 stained cracks, 4 teal, 5 rose, 6 frost, 7 old dirt */
const ICE = /* glsl */ `
// Tides tear the shell along great arcs that run around half of the planet.
float arcs(vec3 p, vec3 bend, int count, int layer, float width) {
  float sum = 0.0;
  for (int i = 0; i < count; i++) {
    vec3 dice = cellVector(ivec3(i, layer, 7));
    vec3 pole = normalize(dice + 0.001);
    float off = abs(dot(p + bend, pole) - dice.y * 0.55);
    float middle = dot(p, normalize(cross(pole, dice.zxy + 0.3)));
    float lasts = smoothstep(-0.35, 0.25, middle + dice.x * 0.4);
    sum = max(sum, (1.0 - smoothstep(width * 0.25, width, off)) * lasts);
  }
  return sum;
}
void paint(vec3 p, out Surface s) {
  vec3 warp = warpOf(p * 1.6, uSeed);
  vec3 ragged = warp * 0.07 + warpOf(p * 12.0, 40.0) * 0.007;
  float fine = fbm(p * 24.0 + warp * 2.0, 7);
  float broad = fbm(p * 1.7 + warp * 1.2 + uSeed, 7);

  float great = arcs(p, ragged, 9, 1, 0.0065);
  float bands = arcs(p, ragged, 9, 1, 0.034);
  float medium = arcs(p, ragged * 1.4, 22, 2, 0.0042);
  float thin = arcs(p, ragged * 1.2, 46, 3, 0.0026);
  float lines = max(great, max(medium * 0.7, thin * 0.42));

  // Where warm ice welled up, the shell broke into rafts that froze again.
  float chaos = smoothstep(0.1, 0.3, fbm(p * 2.6 + warp * 2.2 + 60.0, 7));
  vec2 rafts = plates(p * 17.0 + warp * 3.0);
  float gaps = chaos * (1.0 - smoothstep(0.02, 0.14, rafts.y - rafts.x));
  float pits = craters(p * 6.0, 0.16) * 0.5 + craters(p * 17.0, 0.3) * 0.2;

  s.color = mix(uPalette[0], uPalette[1], smoothstep(-0.25, 0.25, broad + fine * 0.5));
  s.color = mix(s.color, uPalette[2], smoothstep(0.05, 0.4, broad - fine * 0.4) * 0.6);
  // The ice shimmers from teal to rose, depending on how it froze.
  vec3 sheen = mix(uPalette[4], uPalette[5], smoothstep(-0.16, 0.16, fbm(p * 1.3 + warp * 2.0 + 25.0, 5)));
  s.color = mix(s.color, sheen, smoothstep(-0.05, 0.35, fbm(p * 3.0 + warp * 1.5 + 95.0, 7)) * 0.6);
  s.color = mix(s.color, uPalette[7], chaos * 0.32 + smoothstep(0.08, 0.45, fbm(p * 3.6 + warp + 18.0, 7)) * 0.3);
  s.color = mix(s.color, uPalette[3], clamp(bands * 0.26 + lines * 0.62 + gaps * 0.5, 0.0, 0.8));
  s.color *= 1.0 + fine * 0.55;
  s.color = mix(s.color, uPalette[6], smoothstep(0.86, 0.95, abs(p.y) + broad * 0.12) * 0.7);
  s.height = broad * 0.1 + bands * 0.02 - lines * 0.03 - gaps * 0.03 + pits * 0.4 + fine * 0.035;
  s.gloss = 0.3 * (1.0 - lines) * (0.5 + chaos * 0.5);
  s.cover = 0.0;
  s.glow = 0.0;
}
`

/** All eight colors are bands of clouds from south to north. The fifth one also fills the great storm. */
const GAS = /* glsl */ `
vec3 bandColor(float t) {
  t = fract(t) * 8.0;
  int i = int(t);
  return mix(uPalette[i], uPalette[(i + 1) % 8], smoothstep(0.25, 0.75, fract(t)));
}
void paint(vec3 p, out Surface s) {
  vec3 eye = normalize(vec3(0.42, -0.34, 0.86));
  vec3 oval = vec3(1.0, 1.9, 1.0);
  float toEye = distance(p * oval, eye * oval);
  // Every latitude has its own wind, and storms roll along where two of them meet.
  vec3 q = swirl(p, eye, 0.2, 3.4);
  q = swirl(q, normalize(vec3(-0.7, 0.42, 0.5)), 0.1, 3.6);
  q = swirl(q, normalize(vec3(-0.35, -0.5, -0.8)), 0.13, -3.2);
  q = swirl(q, normalize(vec3(0.85, 0.3, -0.3)), 0.09, 3.4);
  q = swirl(q, normalize(vec3(0.1, 0.16, 0.95)), 0.07, 3.0);

  float slow = fbm(q * 2.2 + uSeed, 5);
  vec3 stretched = vec3(q.x * 5.0, q.y * 26.0, q.z * 5.0);
  vec3 roll = vec3(fbm(stretched + slow * 3.0 + uSeed, 6), fbm(stretched + slow * 3.0 + 60.0, 6), 0.0);
  float curl = fbm(vec3(q.x * 11.0, q.y * 48.0, q.z * 11.0) + roll * 4.5, 7);
  float fine = fbm(vec3(q.x * 26.0, q.y * 170.0, q.z * 26.0) + roll * 9.0 + curl * 4.0, 6);
  float bent = q.y + slow * 0.022 + roll.x * 0.03 + curl * 0.012;
  float t = bent * 1.45 + fbm(vec3(bent * 9.0, 3.0, uSeed), 4) * 0.22 + fbm(vec3(bent * 41.0, 9.0, uSeed), 3) * 0.05 + uSeed * 0.1;
  vec3 color = mix(bandColor(t), bandColor(t + 0.13 + roll.y * 0.3), 0.3);
  color *= 1.0 + fine * 0.42 + curl * 0.34 + roll.y * 0.16;

  float rim = exp(-pow((toEye - 0.125) * 34.0, 2.0));
  float inEye = 1.0 - smoothstep(0.07, 0.125, toEye);
  color = mix(color, uPalette[4] * (1.0 + curl * 0.5 + fine * 0.3), inEye * 0.85);
  color = mix(color, uPalette[0], rim * 0.45);
  // Poles are hazier and colder.
  s.color = mix(color, color * vec3(0.6, 0.68, 0.74), smoothstep(0.72, 1.0, abs(p.y)));
  s.cover = 0.0;
  s.height = 0.0;
  s.gloss = 0.0;
  s.glow = 0.0;
}
`

const PAINTERS: Record<SurfaceKind, string> = { living: LIVING, desert: DESERT, lava: LAVA, ice: ICE, gas: GAS }

const program = (kind: SurfaceKind, output: string): string => /* glsl */ `
varying vec2 vUv;
${TOOLS}
${PAINTERS[kind]}
void main() {
  float longitude = vUv.x * 6.2831853;
  float latitude = (vUv.y - 0.5) * 3.14159265;
  Surface s;
  paint(vec3(cos(latitude) * cos(longitude), sin(latitude), cos(latitude) * sin(longitude)), s);
  ${output}
}
`

/** Color and clouds. A square root keeps detail in the shadows of an 8-bit texture. */
export const groundShader = (kind: SurfaceKind): string =>
  program(kind, 'gl_FragColor = vec4(sqrt(clamp(s.color, 0.0, 1.0)), s.cover);')

/** Height, gloss and glow, still in full precision. */
export const heightShader = (kind: SurfaceKind): string => program(kind, 'gl_FragColor = vec4(s.height, s.gloss, s.glow, 1.0);')

/** Turns heights into slopes, because light only cares about those. Square roots again save the shallow ones. */
export const RELIEF_SHADER = /* glsl */ `
uniform sampler2D uHeights;
uniform vec2 uTexel;
varying vec2 vUv;
vec2 pack(vec2 slope) {
  return sign(slope) * sqrt(min(abs(slope) * 0.1, 1.0)) * 0.5 + 0.5;
}
void main() {
  float east = texture2D(uHeights, vUv + vec2(uTexel.x, 0.0)).r - texture2D(uHeights, vUv - vec2(uTexel.x, 0.0)).r;
  float north = texture2D(uHeights, vUv + vec2(0.0, uTexel.y)).r - texture2D(uHeights, vUv - vec2(0.0, uTexel.y)).r;
  // Meridians meet at the poles, so a texel covers less and less ground there.
  float squeeze = max(cos((vUv.y - 0.5) * 3.14159265), 0.06);
  vec2 slope = vec2(east / (uTexel.x * 12.5663706 * squeeze), north / (uTexel.y * 6.2831853));
  gl_FragColor = vec4(pack(slope), texture2D(uHeights, vUv).gb);
}
`
