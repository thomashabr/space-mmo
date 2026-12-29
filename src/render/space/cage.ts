import { type BufferGeometry, CatmullRomCurve3, Color, LatheGeometry, MathUtils, Mesh, Quaternion, ShaderMaterial, SphereGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { PLACES } from '../../sim/atlas.ts'
import { NOISE, OUTPUT } from '../glsl.ts'

// Somebody built a birdcage around a star. The star is the origin, y points up,
// x points out through the door and all lengths are kilometers.

const RADIUS = 232
const FLOOR = -250
/** Where the bars start to bend towards the crown, and how high above that they meet. */
const SHOULDER = 112
const DOME = 205
const BARS = 16
const STEP = (Math.PI * 2) / BARS
/** Half as thick as a bar. */
const BAR = 5
/** One bar is missing its middle, there the door is. Heights, half its angle and how far it stands open. */
const DOOR = { from: -176, spring: 26, top: 104, half: STEP * 0.84, open: 1.72 }
/** The cage hangs on a chain and swings a little. */
const HOOK = new Vector3(0, SHOULDER + DOME + 260, 0)
const SWAY = { seconds: 120, turn: 0.075, tilt: 0.014 }
/** The door stands open for the place that is named after it. */
const BEARING = -Math.atan2(PLACES.opendoor.position.z, PLACES.opendoor.position.x)
/** Bars take away more light than they cover, otherwise nobody would notice them passing by. */
const SHADE = 1.7

const UP = new Vector3(0, 1, 0)

const onWall = (angle: number, y: number, radius = RADIUS): Vector3 => new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius)

/** A round bar along some points. Its texture coordinates are kilometers, so all plates get the same size. */
function bar(points: Vector3[], radius: number, { steps = 48, sides = 8, closed = false } = {}): BufferGeometry {
  const curve = new CatmullRomCurve3(points, closed, 'centripetal')
  return measured(new TubeGeometry(curve, steps, radius, sides, closed), curve.getLength(), Math.PI * 2 * radius)
}

function measured(geometry: BufferGeometry, along: number, around: number): BufferGeometry {
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * along, uv.getY(i) * around)
  return geometry
}

/** Up along the wall and over the dome. */
function upright(angle: number, from: number, to: number): BufferGeometry {
  const points = [0, 0.33, 0.66, 1].map((share) => onWall(angle, MathUtils.lerp(from, Math.min(to, SHOULDER), share)))
  if (to > SHOULDER) {
    for (let i = 1; i <= 9; i++) points.push(onDome(angle, (i / 9) * 1.5))
  }
  return bar(points, BAR)
}

const onDome = (angle: number, bend: number): Vector3 => onWall(angle, SHOULDER + Math.sin(bend) * DOME, Math.cos(bend) * RADIUS)

/** Around the whole cage, or from one side of the door to the other. */
function hoop(y: number, radius: number, thickness: number, gap = 0): BufferGeometry {
  const count = 40
  const points = Array.from({ length: gap ? count + 1 : count }, (_, i) => onWall(MathUtils.lerp(gap, Math.PI * 2 - gap, i / count), y, radius))
  return bar(points, thickness, { steps: 160, closed: gap === 0 })
}

/** The outline of the door as angles and heights, `inset` kilometers smaller. */
function archway(inset: number): [number, number][] {
  const half = DOOR.half - inset / RADIUS
  const from = DOOR.from + inset
  const rise = DOOR.top - inset - DOOR.spring
  const post = [0, 0.3, 0.6, 0.85].map((share) => MathUtils.lerp(from, DOOR.spring, share))
  const arch = Array.from({ length: 13 }, (_, i): [number, number] => {
    const turn = Math.PI * (1 - i / 12)
    return [Math.cos(turn) * half, DOOR.spring + Math.sin(turn) * rise]
  })
  const sill = [0.6, 0.2, -0.2, -0.6].map((side): [number, number] => [side * half, from])
  return [...post.map((y): [number, number] => [-half, y]), ...arch, ...post.toReversed().map((y): [number, number] => [half, y]), ...sill]
}

const alongWall = (outline: readonly [number, number][]): Vector3[] => outline.map(([angle, y]) => onWall(angle, y))

/** Height of the arch above a point of the sill. */
const archAt = (angle: number): number => DOOR.spring + (DOOR.top - DOOR.spring) * Math.sqrt(Math.max(0, 1 - (angle / DOOR.half) ** 2))

function door(): BufferGeometry {
  const frame = archway(9)
  const wide = DOOR.half - 9 / RADIUS
  const leaf = mergeGeometries([
    bar(alongWall(frame), BAR * 0.9, { steps: 150, closed: true }),
    ...[-0.5, 0, 0.5].map((side) => bar([DOOR.from + 9, -60, archAt(side * wide) - 9].map((y) => onWall(side * wide, y)), BAR * 0.62, { steps: 12 })),
    ...[-112, -44, 24].map((y) => bar([-1, -0.5, 0, 0.5, 1].map((side) => onWall(side * wide, y)), BAR * 0.62, { steps: 24 })),
    lock(wide),
  ])
  const hinge = onWall(-DOOR.half, 0)
  return leaf
    .translate(-hinge.x, 0, -hinge.z)
    .rotateY(DOOR.open)
    .translate(hinge.x, 0, hinge.z)
}

/** Round, so that the hole for the key sits in the middle of a face. */
const lock = (side: number): BufferGeometry => {
  const { x, y, z } = onWall(side * 0.86, -78)
  return measured(new SphereGeometry(15, 24, 16).scale(0.42, 1, 1), 40, 24).rotateY(-side).translate(x, y, z)
}

/** The star sits where the bird did. */
function perch(): BufferGeometry[] {
  const half = 96
  const top = SHOULDER + DOME - 6
  const wires = [-1, 1].map((side) => bar([new Vector3(0, -80, side * half), new Vector3(0, 110, side * half * 0.52), new Vector3(0, top, side * 4)], 1.5, { steps: 20, sides: 5 }))
  return [bar([new Vector3(0, -80, -half - 12), new Vector3(0, -80, 0), new Vector3(0, -80, half + 12)], 4, { steps: 10 }), ...wires]
}

/** A tray for whatever a star drops. */
function tray(): BufferGeometry {
  const rim = [[0, -266], [150, -268], [226, -262], [250, -252], [257, -234], [251, -230], [244, -246], [220, -252], [0, -254]].map(([x, y]) => new Vector2(x, y))
  return measured(new LatheGeometry(rim, 96), 900, 560)
}

/** One link of the chain, `y` is the height of its middle. With a smaller `share` it is broken open. */
function link(y: number, turn: number, share = 1): BufferGeometry {
  const points = Array.from({ length: 20 }, (_, i) => {
    const angle = -Math.PI / 2 + (i / 20) * Math.PI * 2 * share
    return new Vector3(Math.cos(angle) * 17, y + Math.sin(angle) * 32, 0).applyAxisAngle(UP, turn)
  })
  return bar(points, 5, { steps: 48, closed: share === 1 })
}

/** A knob, a loop and a chain that nobody holds any more. */
function crown(): BufferGeometry[] {
  const top = SHOULDER + DOME
  const knob = [[0, 34], [9, 32], [17, 22], [18, 10], [28, 2], [24, -8], [0, -10]].map(([x, y]) => new Vector2(x, top + y)).toReversed()
  return [measured(new LatheGeometry(knob, 32), 120, 70), link(top + 60, 0), link(top + 112, 1.3), link(top + 164, 0.2), link(top + 216, 1.5, 0.62)]
}

function build(): BufferGeometry {
  const turns = Array.from({ length: BARS }, (_, i) => i * STEP)
  const [middle, ...others] = turns
  const highest = SHOULDER + DOME
  const joints = turns.flatMap((angle) => [onWall(angle, SHOULDER), onDome(angle, 0.85)])
  const parts = [
    upright(middle, FLOOR, DOOR.from),
    bar([DOOR.top, SHOULDER].map((y) => onWall(middle, y)).concat(Array.from({ length: 9 }, (_, i) => onDome(middle, ((i + 1) / 9) * 1.5))), BAR),
    ...others.map((angle) => upright(angle, FLOOR, highest)),
    hoop(FLOOR + 6, RADIUS, 8),
    hoop(DOOR.from, RADIUS, 4),
    hoop(-34, RADIUS, 4, STEP),
    hoop(SHOULDER, RADIUS, 6),
    hoop(onDome(0, 0.85).y, Math.cos(0.85) * RADIUS, 4.5),
    ...joints.map(({ x, y, z }) => measured(new SphereGeometry(8.5, 12, 8), 53, 27).translate(x, y, z)),
    bar(alongWall(archway(0)), BAR * 1.1, { steps: 160, closed: true }),
    door(),
    ...perch(),
    tray(),
    ...crown(),
  ]
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return geometry
}

const VERTEX = /* glsl */ `
varying vec3 vPlace, vNormal;
varying vec2 vPlate;
void main() {
  vPlace = position;
  vNormal = normal;
  vPlate = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAGMENT = /* glsl */ `
uniform vec3 uLight, uMetal, uEye, uStar;
varying vec3 vPlace, vNormal;
varying vec2 vPlate;
${NOISE}
// Dark joints between plates, softened as soon as a plate is only a few pixels wide.
float jointsOf(vec2 size, float width, out vec2 cell, out float clear) {
  vec2 grid = vPlate / size;
  cell = floor(grid);
  vec2 edge = (0.5 - abs(fract(grid) - 0.5)) * size;
  vec2 pixel = fwidth(vPlate) + 1e-4;
  clear = 1.0 - smoothstep(0.12, 0.5, max(pixel.x / size.x, pixel.y / size.y));
  vec2 line = 1.0 - smoothstep(vec2(width), vec2(width) + pixel * 1.5, edge);
  return max(line.x, line.y) * clear;
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 way = uStar - vPlace;
  float far = length(way);
  vec3 l = way / far;
  vec3 v = normalize(uEye - vPlace);
  vec2 cell, small;
  float clear, sharp;
  float joints = jointsOf(vec2(13.0, 5.2), 0.16, cell, clear);
  float seams = jointsOf(vec2(2.6, 1.3), 0.045, small, sharp);
  vec3 dice = cellVector(ivec3(cell, 3)) * 0.5 + 0.5;
  vec3 crumbs = cellVector(ivec3(small, 9)) * 0.5 + 0.5;
  float stain = fbm(vPlace * 0.05, 4);
  vec3 metal = uMetal * (0.8 + stain * 0.9 + (dice.x - 0.5) * 0.5 * clear + (crumbs.x - 0.5) * 0.3 * sharp);
  metal *= 1.0 - max(joints * 0.75, seams * 0.45);

  // The star is so large and close that its light wraps around the bars.
  float near = min(pow(${RADIUS.toFixed(1)} / far, 2.0), 9.0);
  float light = max((dot(n, l) + 0.22) / 1.22, 0.0) * near;
  vec3 halfway = normalize(l + v);
  float glint = pow(max(dot(n, halfway), 0.0), 34.0) * (0.7 + crumbs.y * 0.6 * sharp) + pow(max(dot(n, halfway), 0.0), 5.0) * 0.14;
  vec3 color = metal * uLight * light * 1.9 + mix(uMetal * 2.2, vec3(1.0), 0.25) * uLight * glint * near * step(-0.2, dot(n, l)) * 1.5;
  // What little the sky gives to the outside.
  color += metal * vec3(0.05, 0.075, 0.05) * (0.7 + 0.3 * n.y);
  // Somebody still lives in there.
  vec2 pane = abs(fract(vPlate / vec2(2.6, 1.3)) - 0.5);
  float lamp = step(0.965, crumbs.z) * step(0.55, dice.z) * sharp * step(max(pane.x, pane.y), 0.16);
  color += vec3(1.0, 0.62, 0.24) * lamp * 0.7;
  gl_FragColor = vec4(color, 1.0);
  ${OUTPUT}
}
`

const turn = new Quaternion()
const inside = new Vector3()

export class Cage {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>
  open = 1
  private readonly starRadius: number
  /** Both as seen from inside the cage. */
  private readonly eye = new Vector3()
  private readonly star = new Vector3()

  constructor(starRadius: number, light: Color) {
    this.starRadius = starRadius
    const material = new ShaderMaterial({
      uniforms: { uLight: { value: light }, uMetal: { value: new Color('#8a6a34') }, uEye: { value: this.eye }, uStar: { value: this.star } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    })
    this.mesh = new Mesh(build(), material)
    this.mesh.frustumCulled = false
  }

  update(viewer: Vector3, time: number, size: number): void {
    const { mesh, eye, star } = this
    const swing = (time / SWAY.seconds) * Math.PI * 2
    mesh.rotation.set(Math.sin(swing * 1.7) * SWAY.tilt, BEARING + Math.sin(swing) * SWAY.turn, Math.cos(swing * 1.3) * SWAY.tilt)
    mesh.scale.setScalar(size)
    // It swings around the end of its chain, not around the star.
    inside.copy(HOOK).applyQuaternion(mesh.quaternion)
    mesh.position.copy(HOOK).sub(inside).multiplyScalar(size)
    turn.copy(mesh.quaternion).invert()
    star.copy(mesh.position).negate().divideScalar(size).applyQuaternion(turn)
    eye.copy(viewer).sub(mesh.position).divideScalar(size).applyQuaternion(turn)
    mesh.position.sub(viewer)
    this.open = this.share()
  }

  /** Bars that stand between the viewer and the star take some of its light away. */
  private share(): number {
    const { eye, starRadius } = this
    const range = Math.hypot(eye.x, eye.z)
    const angle = Math.atan2(eye.z, eye.x)
    // From here the way to the star crosses the wall at this height.
    const height = (eye.y * RADIUS) / Math.max(range, RADIUS)
    let covered = 0
    for (let i = 0; i < BARS; i++) {
      if (i === 0 && height > DOOR.from && height < DOOR.top) continue
      const apart = i * STEP - angle
      const front = Math.cos(apart) * RADIUS
      if (front <= 0 || range <= RADIUS) continue
      // Closer things look larger, so the bar covers more of the star than its own width.
      const nearer = range / (range - front)
      const aside = Math.abs(Math.sin(apart)) * RADIUS * nearer
      if (aside < starRadius) covered += (2 * BAR * nearer * 2 * Math.sqrt(starRadius ** 2 - aside ** 2)) / (Math.PI * starRadius ** 2)
    }
    return 1 - Math.min(0.6, covered * SHADE)
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
