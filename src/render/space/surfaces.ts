import type { SurfaceKind } from '../../content/looks.ts'
import { NOISE } from '../glsl.ts'

// One painter for every kind of planet. Each fills a `Surface` for a point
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

/** 0 abyss, 1 open sea, 2 currents, 3 lagoons, 4 reefs, 5 algae, 6 ice, 7 clouds */
const OCEAN = /* glsl */ `
void paint(vec3 p, out Surface s) {
  vec3 warp = warpOf(p * 1.6, uSeed);
  float fine = fbm(p * 15.0 + warp * 2.5, 6);
  float depth = fbm(p * 1.3 + warp * 1.1 + uSeed, 7);
  s.color = mix(uPalette[0], uPalette[1], smoothstep(-0.22, 0.26, depth + fine * 0.2));

  // Without land in their way currents curl up into eddies as large as continents.
  vec3 q = p + warpOf(p * 6.0, 210.0) * 0.045;
  q = swirl(q, normalize(vec3(0.35, 0.4, 0.85)), 0.46, 4.4);
  q = swirl(q, normalize(vec3(-0.75, -0.3, 0.6)), 0.4, -4.6);
  q = swirl(q, normalize(vec3(-0.5, 0.45, -0.75)), 0.42, 4.2);
  q = swirl(q, normalize(vec3(0.8, -0.4, -0.45)), 0.38, -4.0);
  float current = fbm(q * vec3(2.6, 7.5, 2.6) + warp * 1.6 + 15.0, 8);
  float threads = ridged(q * vec3(4.0, 11.0, 4.0) + warp * 2.0, 5);
  s.color = mix(s.color, uPalette[2], smoothstep(0.0, 0.34, current + fine * 0.2) * 0.6);
  float bloom = smoothstep(0.55, 0.95, threads + current * 0.8) * smoothstep(-0.1, 0.3, fbm(p * 2.3 + 77.0, 5));
  s.color = mix(s.color, uPalette[5], bloom * 0.7);

  // Rims of drowned craters reach up to the light and carry reefs.
  float field = smoothstep(0.02, 0.24, fbm(p * 1.9 + 40.0, 5));
  float ring = craters(p * 9.0 + warp * 0.6, 0.5) + craters(p * 21.0 + 5.0, 0.42) * 0.7;
  float lagoon = smoothstep(0.01, 0.1, -ring) * field;
  float reef = smoothstep(0.05, 0.16, ring + fine * 0.08) * field;
  s.color = mix(s.color, uPalette[3], clamp(lagoon * 0.85 + smoothstep(0.0, 0.06, ring) * field * 0.6, 0.0, 1.0));
  s.color = mix(s.color, uPalette[4], reef * 0.7);
  float cold = smoothstep(0.88, 0.91, abs(p.y) + fbm(p * 5.0 + 7.0, 7) * 0.13);
  s.color = mix(s.color, uPalette[6], cold);
  s.color *= 1.0 + fine * 0.25;
  s.height = fine * 0.05 + threads * 0.02 + cold * 0.08;
  s.gloss = (1.0 - cold) * (1.0 - reef * 0.7);

  vec3 ragged = p + warpOf(p * 7.0, 300.0) * 0.035;
  vec3 c = swirl(ragged, normalize(vec3(-0.2, 0.36, 0.9)), 0.3, 4.6);
  c = swirl(c, normalize(vec3(0.9, -0.36, 0.2)), 0.28, -4.4);
  c = swirl(c, normalize(vec3(-0.6, -0.5, -0.6)), 0.34, -4.0);
  vec3 stream = warpOf(c * vec3(1.8, 2.8, 1.8), 140.0);
  float thick = fbm(c * vec3(2.4, 4.8, 2.4) + stream * 2.6 + 11.0, 9);
  float wisps = fbm(c * vec3(8.0, 14.0, 8.0) + stream * 6.0 + 41.0, 8);
  s.cover = clamp(smoothstep(0.02, 0.42, thick + wisps * 0.3) * (0.7 + 0.6 * wisps), 0.0, 1.0) * 0.92;

  // Plankton lights up wherever a current stirs the water.
  s.glow = clamp(smoothstep(0.42, 1.0, threads + current * 0.7) * (0.45 + fine * 1.6) + reef * 0.35, 0.0, 1.0) * (1.0 - cold);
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

/** 0 shell, 1 its shade, 2 stains, 3 speckles, 4 cracks, 5 blush, 6 glaze, 7 dust in the pores */
const EGGSHELL = /* glsl */ `
// Drops of color with ragged edges that ran a little before they dried.
float speckles(vec3 p, float share) {
  ivec3 cell = ivec3(floor(p));
  float sum = 0.0;
  float ragged = fbm(p * 2.6, 4) * 0.5;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 c = cell + ivec3(x, y, z);
    vec3 dice = cellVector(c) * 0.5 + 0.5;
    if (fract(dice.z * 7.31) > share) continue;
    float size = mix(0.1, 0.42, dice.x * dice.x * dice.x);
    float d = distance(p, vec3(c) + 0.25 + dice.yzx * 0.5) + ragged * size;
    sum = max(sum, (1.0 - smoothstep(size * 0.72, size, d)) * (0.5 + 0.5 * dice.y));
  }
  return sum;
}
void paint(vec3 p, out Surface s) {
  vec3 warp = warpOf(p * 1.4, uSeed);
  float fine = fbm(p * 26.0 + warp * 2.0, 6);
  float broad = fbm(p * 1.5 + warp + uSeed, 6);
  s.color = mix(uPalette[0], uPalette[1], smoothstep(-0.25, 0.3, broad + fine * 0.35));
  s.color = mix(s.color, uPalette[5], smoothstep(-0.05, 0.42, fbm(p * 1.1 + warp * 1.6 + 40.0, 6)) * 0.55);
  s.color = mix(s.color, uPalette[2], smoothstep(0.12, 0.5, fbm(p * 3.2 + warp * 2.0 + 90.0, 7) + fine * 0.2) * 0.4);

  float crowd = smoothstep(-0.3, 0.3, fbm(p * 1.8 + 12.0, 4));
  float specks = speckles(p * 5.0 + warp * 0.8, 0.4) * crowd;
  specks = max(specks, speckles(p * 13.0 + warp, 0.45) * (0.25 + 0.75 * crowd));
  specks = max(specks, speckles(p * 31.0, 0.5) * 0.8);
  s.color = mix(s.color, uPalette[3], specks * 0.82);

  // A net of cracks, finer in some places than in others.
  vec2 large = plates(p * 3.4 + warp * 0.35 + warpOf(p * 14.0, 20.0) * 0.05);
  vec2 small = plates(p * 9.0 + warp * 0.6 + warpOf(p * 30.0, 50.0) * 0.06);
  float crazed = smoothstep(0.0, 0.3, fbm(p * 1.7 + 60.0, 4));
  float cracks = max(1.0 - smoothstep(0.004, 0.026, large.y - large.x), (1.0 - smoothstep(0.004, 0.03, small.y - small.x)) * crazed);
  s.color = mix(s.color, uPalette[4], cracks * 0.8);
  float pores = smoothstep(0.1, 0.45, fbm(p * 90.0, 3));
  s.color = mix(s.color, uPalette[7], pores * 0.4);
  s.color = mix(s.color, uPalette[6], smoothstep(0.1, 0.5, -broad - fine * 0.3) * 0.5);
  s.color *= 1.0 + fine * 0.2;
  s.height = broad * 0.1 + fine * 0.05 - cracks * 0.05 - pores * 0.012 + specks * 0.006;
  s.gloss = 0.32 * (1.0 - cracks) * (1.0 - specks * 0.5);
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

/** 0 glaze, 1 its shade, 2 thin paint, 3 cobalt, 4 where paint gathered, 5 cracks, 6 haze, 7 bare clay */
const CHINA = /* glsl */ `
const float TAU = 6.2831853;
// A stroke of the brush leaves more paint along its edges.
float stroke(float off, float half_) {
  float at = abs(off) / half_;
  return (1.0 - smoothstep(0.86, 1.0, at)) * (0.72 + 0.28 * at * at);
}
float inside(float edge, float soft) {
  return smoothstep(0.0, soft, edge);
}
// Two lines, a thick one and a thin one.
float border(float at, float side) {
  return max(stroke(at, 0.011), stroke(at - 0.028 * side, 0.0045));
}
float lattice(vec2 q) {
  float a = fract(q.x + q.y) - 0.5, b = fract(q.x - q.y) - 0.5;
  float lines = max(stroke(a, 0.055), stroke(b, 0.055));
  float dot_ = 1.0 - smoothstep(0.13, 0.16, length(vec2(fract(q.x + q.y + 0.5) - 0.5, fract(q.x - q.y + 0.5) - 0.5)));
  return max(lines, dot_ * 0.9);
}
// A pointed leaf that stands on the lower edge, with a smaller one inside. x is -0.5 to 0.5, y 0 to 1.
float leaf(vec2 q) {
  float wide = 0.45 * pow(max(1.0 - pow(max(q.y, 0.0), 1.7), 0.0), 0.62) * smoothstep(-0.02, 0.1, q.y);
  float edge = wide - abs(q.x);
  float sum = stroke(edge - 0.035, 0.03) * step(0.0, q.y);
  sum = max(sum, stroke(edge - 0.105, 0.012) * step(0.12, q.y));
  sum = max(sum, inside(edge - 0.15, 0.02) * (0.36 + 0.3 * q.y));
  sum = max(sum, stroke(q.x, 0.012) * step(0.0, edge - 0.1) * step(q.y, 0.7));
  float ribs = fract(q.y * 7.0 - abs(q.x) * 6.0) - 0.5;
  return max(sum, stroke(ribs, 0.13) * step(0.0, edge - 0.17) * 0.85);
}
// A wave that rolls over, again and again.
float wave(vec2 q) {
  vec2 c = q - vec2(0.02, 0.56);
  float r = length(c);
  float turn = atan(c.y, c.x) / TAU;
  float curl = stroke(fract(r * 2.9 - turn + 0.12) - 0.5, 0.17) * (1.0 - smoothstep(0.4, 0.46, r));
  float swell = inside(0.17 + 0.05 * cos(q.x * TAU) - q.y, 0.03) * 0.7;
  return max(curl, swell);
}
float bloom(vec2 q, float petals, float phase) {
  float r = length(q);
  float a = atan(q.y, q.x) + phase;
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    float size = 1.0 - float(i) * 0.3;
    float edge = size * (0.82 + 0.18 * pow(abs(cos(a * petals * 0.5 + float(i) * 1.1)), 0.7)) - r;
    float fill = inside(edge, 0.03);
    sum = mix(sum, 0.16 + 0.42 * smoothstep(0.34, 0.0, edge), fill);
    sum = max(sum, stroke(edge - 0.03, 0.034));
    float creases = abs(sin(a * petals * 0.5 + float(i) * 1.1));
    sum = max(sum, stroke(1.0 - creases, 0.1) * fill * step(r, size) * step(size - 0.27, r) * 0.8);
  }
  return max(sum, 1.0 - smoothstep(0.12, 0.15, r));
}
// Leaves along a stem that winds between the flowers.
float vine(float u, float v) {
  float swing = 0.3 * sin(u * TAU);
  float sum = stroke(v - swing, 0.028);
  for (int i = 0; i < 6; i++) {
    float at = (float(i) + 0.5) / 6.0;
    float side = mod(float(i), 2.0) * 2.0 - 1.0;
    vec2 q = vec2(fract(u - at + 0.5) - 0.5, v - 0.3 * sin(at * TAU)) * vec2(2.0, 1.0);
    q.y *= side;
    float lean = 0.9;
    q = vec2(q.x * cos(lean) + q.y * sin(lean), q.y * cos(lean) - q.x * sin(lean)) - vec2(0.24, 0.0);
    float edge = 0.085 * (1.0 - pow(abs(q.x) / 0.24, 1.8)) - abs(q.y);
    if (abs(q.x) < 0.24) sum = max(sum, max(inside(edge, 0.012) * (0.45 + 0.4 * step(0.0, q.y)), stroke(q.y, 0.008)));
  }
  return sum;
}
void paint(vec3 p, out Surface s) {
  vec3 warp = warpOf(p * 1.6, uSeed);
  float fine = fbm(p * 24.0 + warp * 2.0, 6);
  // No hand is perfectly steady.
  float latitude = asin(clamp(p.y, -1.0, 1.0)) + fbm(p * 6.0 + 5.0, 3) * 0.012;
  float around = atan(p.z, p.x) / TAU + fbm(p * 6.0 + 55.0, 3) * 0.002;
  float side = latitude < 0.0 ? -1.0 : 1.0;
  float up = abs(latitude);
  float ink = max(max(border(up - 0.31, 1.0), border(up - 0.55, -1.0)), max(border(up - 0.92, 1.0), border(up - 1.16, -1.0)));
  if (up < 0.3) {
    float cells = 8.0;
    float u = around * cells;
    vec2 q = vec2(fract(u) - 0.5, latitude / 0.3);
    // One flower above the stem, the next one below it.
    ink = max(ink, vine(u, q.y));
    vec2 upper = vec2((fract(u + 0.25) - 0.5) * 2.62, q.y + 0.34);
    vec2 lower = vec2((fract(u + 0.75) - 0.5) * 2.62, q.y - 0.34);
    for (int i = 0; i < 2; i++) {
      vec2 f = (i == 0 ? upper : lower) / 0.52;
      float d = length(f);
      if (d < 1.12) ink = d < 1.02 ? bloom(f, i == 0 ? 8.0 : 6.0, float(i)) : 0.0;
    }
  } else if (up > 0.345 && up < 0.515) {
    ink = max(ink, lattice(vec2(around * 90.0, (up - 0.345) / 0.17 * 2.5)));
  } else if (up > 0.56 && up < 0.91) {
    float count = side > 0.0 ? 24.0 : 18.0;
    vec2 q = vec2(fract(around * count) - 0.5, (up - 0.565) / 0.33);
    ink = max(ink, leaf(q));
    vec2 between = vec2(fract(around * count + 0.5) - 0.5, (q.y - 0.42) / 0.62);
    float free = step(0.45 * pow(max(1.0 - pow(max(q.y, 0.0), 1.7), 0.0), 0.62), abs(q.x));
    ink = max(ink, leaf(between) * free * 0.8);
  } else if (up > 0.955 && up < 1.125) {
    ink = max(ink, wave(vec2(fract(around * 26.0 * side) - 0.5, (up - 0.955) / 0.17)));
  } else if (up > 1.17) {
    float r = (1.5707963 - up) / 0.4;
    ink = max(ink, bloom(vec2(cos(around * TAU), sin(around * TAU)) * r * 1.06, 14.0, 0.0));
  }
  // Paint soaked in more here and less there, and the oldest parts have worn off.
  float soaked = 0.86 + fbm(p * 9.0 + 70.0, 5) * 0.9 + fine * 0.3;
  float worn = smoothstep(0.24, 0.5, fbm(p * 2.4 + warp * 1.4 + 33.0, 7) + fine * 0.2);
  ink = clamp(ink * soaked, 0.0, 1.0) * (1.0 - worn * 0.8);
  vec3 glaze = mix(uPalette[0], uPalette[1], smoothstep(-0.2, 0.35, fbm(p * 1.8 + warp + uSeed, 6)));
  vec3 paint_ = mix(uPalette[2], uPalette[3], smoothstep(0.25, 0.75, ink));
  paint_ = mix(paint_, uPalette[4], smoothstep(0.8, 1.0, ink));
  s.color = mix(glaze, paint_, smoothstep(0.0, 0.3, ink));

  vec2 net = plates(p * 7.0 + warp * 0.5 + warpOf(p * 22.0, 20.0) * 0.06);
  float crazed = smoothstep(-0.08, 0.2, fbm(p * 1.5 + 60.0, 4));
  float cracks = (1.0 - smoothstep(0.004, 0.022, net.y - net.x)) * crazed;
  s.color = mix(s.color, uPalette[5], cracks * 0.75);
  // Here and there a splinter came off.
  float chipped = smoothstep(0.012, 0.03, -craters(p * 5.0 + 9.0, 0.1) - 0.2 + fine * 0.06);
  s.color = mix(s.color, uPalette[7] * (0.8 + fine), chipped);
  s.height = fine * 0.008 - cracks * 0.03 - chipped * 0.14 + ink * 0.004;
  s.gloss = 0.6 * (1.0 - chipped) * (1.0 - cracks);
  vec3 stream = warpOf(p * vec3(1.6, 3.4, 1.6), 140.0);
  float haze = fbm(p * vec3(2.2, 7.0, 2.2) + stream * 2.2 + 11.0, 8);
  s.cover = smoothstep(0.16, 0.6, haze) * 0.5;
  s.glow = 0.0;
}
`

const PAINTERS: Record<SurfaceKind, string> = { living: LIVING, ocean: OCEAN, desert: DESERT, lava: LAVA, ice: ICE, gas: GAS, eggshell: EGGSHELL, china: CHINA }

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
