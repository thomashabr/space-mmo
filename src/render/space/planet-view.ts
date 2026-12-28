import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector2,
  Vector3,
} from 'three'
import { PLANET_LOOKS } from '../../content/looks.ts'
import { PLANETS } from '../../sim/atlas.ts'
import type { PlanetId } from '../../sim/types.ts'
import { NOISE, OUTPUT } from '../glsl.ts'
import { createRingProfile } from './ring-profile.ts'
import type { PlanetMaps } from './surface-painter.ts'

// The viewer is always the origin here, so a point's position is also the line of sight.

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const SURFACE = /* glsl */ `
uniform sampler2D uGround, uRelief, uProfile;
uniform vec3 uStar, uToStar, uAir, uGlow, uCenter, uAxis;
uniform vec2 uRing;
uniform float uRadius, uDensity, uSlope, uDayGlow;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorld;
vec2 unpack(vec2 slope) {
  slope = slope * 2.0 - 1.0;
  return sign(slope) * slope * slope * 10.0;
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(-vWorld);
  vec3 east = normalize(cross(uAxis, n));
  vec3 north = cross(n, east);
  float light = dot(n, uToStar);
  float facing = max(dot(n, v), 0.0);

  vec4 relief = texture2D(uRelief, vUv);
  vec2 slope = unpack(relief.xy) * uSlope;
  vec3 ground = normalize(n - east * slope.x - north * slope.y);
  // Slopes may catch light a little beyond the edge of night, but not in the middle of it.
  float groundLight = max(dot(ground, uToStar), 0.0) * smoothstep(-0.12, 0.08, light);

  vec4 paint = texture2D(uGround, vUv);
  vec3 color = paint.rgb * paint.rgb;
  float cover = paint.a;
  // Clouds float above the ground, so their shadow falls a bit further from the star.
  float squeeze = max(length(cross(uAxis, n)), 0.06);
  vec2 drift = vec2(dot(uToStar, east) / (6.2831853 * squeeze), dot(uToStar, north) / 3.14159265) * 0.007;
  float shadow = texture2D(uGround, vUv + drift).a;

  float open = 1.0;
  if (uRing.y > 0.0) {
    vec3 p = vWorld - uCenter;
    float travel = -dot(p, uAxis) / dot(uToStar, uAxis);
    float r = (length(p + uToStar * travel) / uRadius - uRing.x) / (uRing.y - uRing.x);
    if (travel > 0.0 && r > 0.0 && r < 1.0) open = 1.0 - texture2D(uProfile, vec2(r, 0.5)).a * 0.85;
  }

  float day = smoothstep(-0.06, 0.3, light);
  vec3 lit = color * groundLight * (1.0 - shadow * 0.55 * (1.0 - cover));
  // The star mirrors in water as a soft, stretched patch.
  vec3 halfway = normalize(uToStar + v);
  float glint = pow(max(dot(normalize(mix(n, ground, 0.4)), halfway), 0.0), 170.0) * 0.75 + pow(max(dot(n, halfway), 0.0), 18.0) * 0.07;
  lit += relief.b * glint * (1.0 - cover) * day;
  lit = mix(lit, vec3(0.92) * max(light + 0.06, 0.0), cover);
  // Light that crosses a lot of air loses its blue first.
  float dusk = smoothstep(-0.14, 0.02, light) * (1.0 - smoothstep(0.02, 0.32, light));
  lit *= mix(vec3(1.0), vec3(1.18, 0.62, 0.34), dusk * uDensity);

  float rim = pow(1.0 - facing, 3.0);
  vec3 air = uAir * uDensity * (rim * 0.85 + 0.045) * smoothstep(-0.16, 0.42, light);
  air = mix(air, air * vec3(1.6, 0.7, 0.4), dusk * 0.7);

  float night = mix(uDayGlow, 1.0, 1.0 - smoothstep(-0.1, 0.12, light));
  vec3 dark = uGlow * relief.a * relief.a * (1.0 - cover * 0.85) * night * 2.6;
  // Whatever glows also lights the ground around. Blurred versions of the map tell how much of it is near.
  float near = textureLod(uRelief, vUv, 5.0).a + textureLod(uRelief, vUv, 3.0).a * 0.6;
  dark += uGlow * (color * 2.2 + 0.012) * near * night;
  gl_FragColor = vec4((lit * (1.0 - rim * uDensity * 0.35) + air) * uStar * open + dark, 1.0);
  ${OUTPUT}
}
`

const HALO = /* glsl */ `
uniform vec3 uToStar, uAir, uCenter;
uniform float uRadius, uDensity;
varying vec3 vWorld;
void main() {
  // Height at which this line of sight passes the planet.
  vec3 ray = normalize(vWorld);
  vec3 closest = ray * dot(uCenter, ray) - uCenter;
  float height = length(closest) / uRadius - 1.0;
  if (height < 0.0) discard;
  float day = smoothstep(-0.28, 0.45, dot(normalize(closest), uToStar));
  float glow = exp(-height * 130.0) * 0.8 + exp(-height * 34.0) * 0.16;
  gl_FragColor = vec4(uAir * glow * day * uDensity, 1.0);
  ${OUTPUT}
}
`

const RING = /* glsl */ `
uniform sampler2D uProfile;
uniform vec3 uStar, uToStar, uCenter, uAxis;
uniform float uRadius;
uniform vec2 uRing;
varying vec3 vWorld;
${NOISE}
void main() {
  vec3 p = vWorld - uCenter;
  float reach = length(p) / uRadius;
  float r = (reach - uRing.x) / (uRing.y - uRing.x);
  vec4 ice = texture2D(uProfile, vec2(r, 0.5));
  float range = length(vWorld);
  // Up close the ring turns out to be millions of separate threads and clumps.
  float close = 1.0 - smoothstep(12.0, 75.0, range);
  if (close > 0.0) {
    float threads = noise(vec3(reach * 900.0, 0.0, 0.0)) + noise(vec3(reach * 2600.0, 3.0, 0.0)) * 0.7;
    float clumps = noise(p * 0.9) * 0.7 + noise(p * 3.1) * 0.5;
    ice.a = clamp(ice.a * (1.0 + (threads * 0.9 + clumps * 0.6) * close), 0.0, 1.0);
  }

  // The planet's shadow falls across the far side.
  float along = dot(p, uToStar);
  float miss = length(p - uToStar * along) / uRadius;
  float open = along < 0.0 ? smoothstep(0.985, 1.02, miss) : 1.0;

  vec3 v = normalize(-vWorld);
  float sameSide = step(0.0, dot(uAxis, v) * dot(uAxis, uToStar));
  float scatter = pow(max(dot(-v, uToStar), 0.0), 6.0);
  float brightness = mix(0.16, 0.62, sameSide) + scatter * 0.9;
  gl_FragColor = vec4(ice.rgb * uStar * brightness * mix(0.012, 1.0, open), ice.a * smoothstep(1.5, 5.0, range));
  ${OUTPUT}
}
`

/** One planet as seen from anywhere in the system. Distances are in kilometers. */
export class PlanetView {
  readonly group = new Group()
  readonly id: PlanetId
  private readonly body: Mesh
  private readonly uniforms

  /** `light` is the color of the star. */
  constructor(id: PlanetId, light: Color, maps: PlanetMaps, anisotropy: number) {
    this.id = id
    const { radius, axis, ring } = PLANETS[id]
    const { surface, air, glow, relief, seed, ring: dust } = PLANET_LOOKS[id]
    const up = new Vector3(axis.x, axis.y, axis.z)
    this.uniforms = {
      uGround: { value: maps.ground },
      uRelief: { value: maps.relief },
      uProfile: { value: ring && dust ? createRingProfile(dust, seed, anisotropy) : (null as Texture | null) },
      uStar: { value: light.clone().multiplyScalar(1.5) },
      uToStar: { value: new Vector3() },
      uAir: { value: new Color(air.color) },
      uGlow: { value: new Color(glow) },
      uCenter: { value: this.group.position },
      uAxis: { value: up },
      uRing: { value: ring ? new Vector2(ring.inner, ring.outer) : new Vector2() },
      uRadius: { value: radius },
      uDensity: { value: air.density },
      uSlope: { value: relief },
      // Lava glows through the day, cities switch their lights off.
      uDayGlow: { value: surface === 'lava' ? 0.4 : 0 },
    }
    const { uniforms } = this
    this.body = new Mesh(new SphereGeometry(radius, 160, 80), new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: SURFACE }))
    const halo = new Mesh(
      new SphereGeometry(radius * 1.12, 96, 48),
      new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: HALO, transparent: true, depthWrite: false, blending: AdditiveBlending }),
    )
    halo.renderOrder = 1
    this.group.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up))
    this.group.add(this.body, halo)
    if (ring) {
      const disc = new Mesh(
        new RingGeometry(radius * ring.inner, radius * ring.outer, 256, 24).rotateX(-Math.PI / 2),
        new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: RING, transparent: true, depthWrite: false, side: DoubleSide }),
      )
      // The ring lies between the viewer and the glow of the air.
      disc.renderOrder = 2
      this.group.add(disc)
    }
  }

  wear(maps: PlanetMaps): void {
    this.uniforms.uGround.value = maps.ground
    this.uniforms.uRelief.value = maps.relief
  }

  /** `scale` enlarges planets on the map, where their true size would leave only dots. */
  update(viewer: Vector3, time: number, scale: number): void {
    const { position, radius } = PLANETS[this.id]
    const { group, uniforms } = this
    group.position.set(position.x - viewer.x, position.y - viewer.y, position.z - viewer.z)
    group.scale.setScalar(scale)
    uniforms.uRadius.value = radius * scale
    uniforms.uToStar.value.set(-position.x, -position.y, -position.z).normalize()
    this.body.rotation.y = time * 0.0008
  }

  dispose(): void {
    this.uniforms.uProfile.value?.dispose()
    this.group.traverse((part) => {
      if (!(part instanceof Mesh)) return
      part.geometry.dispose()
      part.material.dispose()
    })
  }
}
