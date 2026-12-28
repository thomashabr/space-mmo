import {
  Color,
  type CubeTexture,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { NOISE, OUTPUT } from '../glsl.ts'

// Light does not travel straight here, so the far side of the disc shows above
// and below the hole. Following every ray would be too slow for each frame. But
// where a ray ends up depends only on the place of the viewer, so the ways are
// computed once into a map and only the fire that they meet moves.
//
// All lengths are in radii of the horizon.

/** Radius of the shadow that such a hole throws, compared to its horizon. */
const SHADOW = 2.598
const INNER = 2.75
const OUTER = 11.5
/** Half the width of the picture. */
const WINDOW = 16
/** Gives the middle of the map more of its pixels. */
const FOCUS = 1.5
/** Points across the disc. */
const AXIS = new Vector3(0.24, 1, 0.13).normalize()
const EAST = new Vector3().crossVectors(AXIS, new Vector3(0, 0, 1)).normalize()
const NORTH = new Vector3().crossVectors(EAST, AXIS)
/** The map is still good enough after moving by this share of the distance. */
const TOLERANCE = 0.012

const RAYS = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 outHits;
layout(location = 1) out vec4 outWay;
uniform vec3 uEye, uRight, uUp, uAxis, uEast, uNorth;
in vec2 vUv;
// Close to infinity in one direction and in the other one become the same zero.
vec2 folded(vec3 at) {
  vec2 p = vec2(dot(at, uEast), dot(at, uNorth));
  return p / max(dot(p, p), 1.0);
}
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  vec2 aim = q * pow(max(length(q), 1e-4), ${(FOCUS - 1).toFixed(2)});
  vec3 x = uEye;
  vec3 v = normalize((uRight * aim.x + uUp * aim.y) * ${WINDOW.toFixed(1)} - uEye);
  vec3 spin = cross(x, v);
  float h2 = dot(spin, spin);
  float leave = length(uEye) * 1.02;
  vec2 hits[2];
  hits[0] = hits[1] = vec2(0.0);
  int found = 0;
  float fallen = 0.0;
  for (int i = 0; i < 170; i++) {
    float r = length(x);
    float dt = r * 0.065;
    v -= 0.75 * h2 * x / pow(r, 5.0) * dt;
    vec3 next = x + v * dt;
    float reach = length(next);
    v -= 0.75 * h2 * next / pow(reach, 5.0) * dt;
    float before = dot(x, uAxis);
    float after = dot(next, uAxis);
    if (before * after < 0.0 && found < 2) hits[found++] = folded(mix(x, next, before / (before - after)));
    x = next;
    if (reach < 1.0) { fallen = 1.0; break; }
    if (reach > leave && dot(x, v) > 0.0) break;
  }
  if (fallen > 0.0) for (int i = found; i < 2; i++) hits[i] = normalize(folded(x) + 1e-5);
  outHits = vec4(hits[0], hits[1]);
  outWay = vec4(normalize(v), fallen);
}
`

const PICTURE = /* glsl */ `
uniform sampler2D uHits, uWay;
uniform samplerCube uSky;
uniform vec3 uEast, uNorth, uHot, uCool;
uniform float uTime;
varying vec2 vPoint;
varying vec3 vRay;
${NOISE}
// Inner parts orbit faster, which would wind any pattern up into nothing. So two patterns take turns.
float streaks(vec2 way, float r, float age, float shift) {
  float angle = 5.2 * pow(r, -1.5) * age;
  vec2 q = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * way;
  return noise(vec3(q * 1.5, r * 1.7 + shift)) + noise(vec3(q * 3.1, r * 4.3 + shift)) * 0.62 + noise(vec3(q * 7.0, r * 10.0 + shift)) * 0.38;
}
vec4 fire(vec2 folded, vec3 ray) {
  float r = 1.0 / sqrt(max(dot(folded, folded), 1e-6));
  if (r < ${INNER.toFixed(2)} || r > ${OUTER.toFixed(1)}) return vec4(0.0);
  vec2 way = folded * r;
  float early = fract(uTime / 26.0);
  float late = fract(uTime / 26.0 + 0.5);
  float n = mix(streaks(way, r, early * 26.0, 0.0), streaks(way, r, late * 26.0, 31.0), abs(early * 2.0 - 1.0));
  float density = smoothstep(${INNER.toFixed(2)}, ${(INNER + 0.55).toFixed(2)}, r) * (1.0 - smoothstep(5.2, ${OUTER.toFixed(1)}, r));
  density *= clamp(0.7 + n * 1.25, 0.03, 1.7);
  float heat = pow(${INNER.toFixed(2)} / r, 1.55);
  vec3 color = mix(uCool, uHot, clamp(heat * 1.25 + n * 0.22, 0.0, 1.0)) * (0.14 + heat * 1.5) * (0.6 + n * 0.8);
  // The side that comes towards us is brighter. Reality would hide the other one almost completely.
  vec3 course = uNorth * way.x - uEast * way.y;
  float speed = 0.36 * sqrt(${INNER.toFixed(2)} / r);
  color *= pow(1.0 / (1.0 + speed * dot(course, ray)), 3.0);
  return vec4(color, clamp(density * 1.5, 0.0, 1.0));
}
void main() {
  float reach = length(vPoint);
  if (reach > 1.0) discard;
  vec2 uv = vPoint * pow(max(reach, 1e-4), ${(1 / FOCUS - 1).toFixed(4)}) * 0.5 + 0.5;
  vec4 hits = texture2D(uHits, uv);
  vec4 way = texture2D(uWay, uv);
  vec3 ray = normalize(vRay);
  vec4 near = fire(hits.xy, ray);
  vec4 far = fire(hits.zw, ray);
  float fallen = smoothstep(0.25, 0.75, way.a);
  // Close to the hole the sky is bent, farther away the real stars take over.
  float bent = 1.0 - smoothstep(${((SHADOW * 1.5) / WINDOW).toFixed(3)}, ${((SHADOW * 3) / WINDOW).toFixed(3)}, reach);
  vec3 behind = textureCube(uSky, way.xyz).rgb * (1.0 - fallen) * bent;
  float cover = max(fallen, bent);
  vec3 color = mix(behind, far.rgb, far.a);
  cover = max(cover, far.a);
  color = mix(color, near.rgb, near.a);
  cover = max(cover, near.a);
  // Gas above the disc glows a little as well.
  color += uCool * 0.05 * exp(-reach * 5.0) * (1.0 - fallen) * (1.0 - smoothstep(0.7, 1.0, reach));
  gl_FragColor = vec4(color, cover);
  ${OUTPUT}
}
`

export class BlackHole {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>
  private readonly renderer: WebGLRenderer
  private readonly map: WebGLRenderTarget
  private readonly rays: ShaderMaterial
  private readonly quad: FullScreenQuad
  /** Kilometers in one radius of the horizon. */
  private readonly unit: number
  private readonly right = new Vector3()
  private readonly up = new Vector3()
  private readonly eye = new Vector3(Infinity)
  private readonly time = { value: 0 }

  /** `radius` is the one of the shadow, in kilometers. */
  constructor(renderer: WebGLRenderer, radius: number, sky: CubeTexture, size: number) {
    this.renderer = renderer
    this.unit = radius / SHADOW
    this.map = new WebGLRenderTarget(size, size, {
      count: 2,
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    })
    const axes = { uAxis: { value: AXIS }, uEast: { value: EAST }, uNorth: { value: NORTH } }
    const view = { uRight: { value: this.right }, uUp: { value: this.up } }
    this.rays = new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: { ...axes, ...view, uEye: { value: this.eye } },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        out vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: RAYS,
    })
    this.quad = new FullScreenQuad(this.rays)
    const [hits, way] = this.map.textures
    const material = new ShaderMaterial({
      uniforms: {
        ...axes,
        ...view,
        uHits: { value: hits },
        uWay: { value: way },
        uSky: { value: sky },
        uTime: this.time,
        uHot: { value: new Color('#ffe2b8') },
        uCool: { value: new Color('#ff6a1f') },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform vec3 uRight, uUp;
        varying vec2 vPoint;
        varying vec3 vRay;
        void main() {
          vPoint = position.xy;
          vec3 world = modelMatrix[3].xyz + (uRight * position.x + uUp * position.y) * length(modelMatrix[0].xyz);
          vRay = world;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: PICTURE,
    })
    this.mesh = new Mesh(new PlaneGeometry(2, 2), material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -6
  }

  update(viewer: Vector3, time: number): void {
    this.time.value = time
    this.mesh.position.copy(viewer).negate()
    this.mesh.scale.setScalar(this.unit * WINDOW)
    const moved = this.eye.distanceTo(viewer.clone().divideScalar(this.unit)) / this.eye.length()
    if (!(moved < TOLERANCE)) this.follow(viewer)
  }

  /** Follows all rays from a new place. */
  private follow(viewer: Vector3): void {
    this.eye.copy(viewer).divideScalar(this.unit)
    const towards = viewer.clone().normalize().negate()
    this.right.crossVectors(towards, Math.abs(towards.y) > 0.99 ? NORTH : AXIS).normalize()
    this.up.crossVectors(this.right, towards)
    const previous = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(this.map)
    this.quad.render(this.renderer)
    this.renderer.setRenderTarget(previous)
  }

  dispose(): void {
    this.map.dispose()
    this.rays.dispose()
    this.quad.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
