import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  type Color,
  DataTexture,
  FloatType,
  Mesh,
  NearestFilter,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import { randomBetween, randomDirection } from '../../sim/random.ts'
import { noise } from '../../sim/stones/noise.ts'
import { NOISE, OUTPUT } from '../glsl.ts'

// A planet that was cracked open like an egg. Its crust is cut into pieces once, and
// the graphics card moves them. Lengths are shares of the radius of the planet.

const THICKNESS = 0.13
const YOLK = 0.62
const PIECES = 86
/** More tries spread the pieces more evenly. */
const TRIES = 14
/** Radians around the middle of the hole. Closer pieces have flown off, farther ones are loose up to the second angle. */
const HOLE = 0.42
const LOOSE = 1.02
/** Half the width of the cracks, in shares of the radius as well. */
const CRACK = 0.0022
/** Rows of a broken edge from the outside to the inside. */
const LAYERS = [0, 0.3, 0.66, 1]
/** Numbers for every corner: place, direction, map, piece and depth. */
const FLOATS = 10
/** Triangles cut between two frames. */
const PORTION = 2600

interface Piece {
  middle: Vector3
  /** Radians from the middle of the hole. */
  away: number
}

interface Corner {
  place: Vector3
  /** How much closer this piece is than any other one. Below zero the corner belongs to another piece. */
  lead: number
}

/** Small pieces around the hole, large ones on the far side. */
const sizeAt = (away: number): number => 0.3 + 0.75 * Math.min(1, Math.max(0, (away - 0.25) / 1.5))

function scatter(hole: Vector3): Piece[] {
  const dice = { randomState: 60 }
  const pieces: Piece[] = []
  while (pieces.length < PIECES) {
    let best: Piece | null = null
    let widest = -1
    for (let i = 0; i < TRIES; i++) {
      const middle = new Vector3().copy(randomDirection(dice))
      const away = middle.angleTo(hole)
      const room = Math.min(9, ...pieces.map((other) => middle.distanceTo(other.middle) / sizeAt((away + other.away) / 2)))
      if (room <= widest) continue
      widest = room
      best = { middle, away }
    }
    if (best) pieces.push(best)
  }
  return pieces
}

/** Where a point of a square ends up when it is folded around a ball. All triangles get almost the same size. */
function folded(u: number, v: number): Vector3 {
  const z = 1 - Math.abs(u) - Math.abs(v)
  if (z >= 0) return new Vector3(u, v, z).normalize()
  return new Vector3((1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1), z).normalize()
}

/** Cracks look for the weakest way, which is never straight. */
function strayed({ x, y, z }: Vector3): Vector3 {
  const shift = (scale: number, seed: number, reach: number) =>
    new Vector3(noise(x * scale + seed, y * scale, z * scale), noise(x * scale, y * scale + seed, z * scale), noise(x * scale, y * scale, z * scale + seed)).multiplyScalar(reach)
  return new Vector3(x, y, z).add(shift(3.1, 7.3, 0.13)).add(shift(11, 3.7, 0.035)).add(shift(29, 1.9, 0.012))
}

/** Cuts everything off a triangle that belongs to other pieces. The two new corners, if there are any, come last. */
function trim(corners: readonly Corner[]): { polygon: Vector3[]; cut: [Vector3, Vector3] | null } {
  const polygon: Vector3[] = []
  const crossings: Vector3[] = []
  let leaves: Vector3 | null = null
  for (const [i, from] of corners.entries()) {
    const to = corners[(i + 1) % corners.length]
    if (from.lead >= 0) polygon.push(from.place)
    if (from.lead >= 0 === to.lead >= 0) continue
    const crossing = from.place.clone().lerp(to.place, from.lead / (from.lead - to.lead)).normalize()
    polygon.push(crossing)
    crossings.push(crossing)
    if (from.lead >= 0) leaves = crossing
  }
  if (crossings.length < 2 || !leaves) return { polygon, cut: null }
  return { polygon, cut: [leaves, crossings[0] === leaves ? crossings[1] : crossings[0]] }
}

/** Longitude and latitude, the way the maps are painted. `near` keeps triangles from spanning the seam. */
function onMap({ x, y, z }: Vector3, near?: number): [number, number] {
  let u = Math.atan2(z, -x) / (Math.PI * 2)
  if (near !== undefined) u = Math.abs(y) > 0.9995 ? near : u - Math.round(u - near)
  return [u, 1 - Math.acos(Math.min(1, Math.max(-1, y))) / Math.PI]
}

/** Everything is written into one long list, because moving pieces one by one would need as many draw calls. */
class Crust {
  private readonly numbers: number[] = []

  private corner(place: Vector3, facing: Vector3, [u, v]: [number, number], piece: number, depth: number): void {
    this.numbers.push(place.x, place.y, place.z, facing.x, facing.y, facing.z, u, v, piece, depth)
  }

  /** One piece of ground and the ceiling below it. */
  addFace(polygon: readonly Vector3[], piece: number, hasCeiling: boolean): void {
    const [u] = onMap(polygon[0])
    const spots = polygon.map((place) => onMap(place, u))
    for (let i = 1; i < polygon.length - 1; i++) {
      for (const k of [0, i, i + 1]) this.corner(polygon[k], polygon[k], spots[k], piece, 0)
      if (!hasCeiling) continue
      for (const k of [0, i + 1, i]) this.corner(polygon[k].clone().multiplyScalar(1 - THICKNESS), polygon[k].clone().negate(), spots[k], piece, 1)
    }
  }

  /** The broken edge between two corners. */
  addEdge([from, to]: [Vector3, Vector3], middle: Vector3, piece: number): void {
    const rows = LAYERS.map((depth) =>
      [from, to].map((top) => {
        const place = top.clone().multiplyScalar(1 - depth * THICKNESS)
        // Harder layers stick out a little. Where the edge meets ground and ceiling it has to fit exactly.
        const rough = depth > 0 && depth < 1 ? noise(top.x * 21, top.y * 21, top.z * 21 + depth * 9) * 0.02 - 0.004 : 0
        return place.addScaledVector(middle.clone().sub(top).normalize(), rough)
      }),
    )
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
    for (let row = 0; row < rows.length - 1; row++) {
      const [[p, q], [r, s]] = [rows[row], rows[row + 1]]
      const facing = c.crossVectors(a.subVectors(r, p), b.subVectors(q, p)).normalize()
      const [upper, lower] = [Math.max(LAYERS[row], 0.01), LAYERS[row + 1]]
      for (const [place, depth] of [[p, upper], [r, lower], [q, upper], [q, upper], [r, lower], [s, lower]] as const) this.corner(place, facing, [0, 0], piece, depth)
    }
  }

  finish(radius: number): BufferGeometry {
    const count = this.numbers.length / FLOATS
    const parts = { position: 3, normal: 3, uv: 2, aPiece: 2 }
    const geometry = new BufferGeometry()
    let offset = 0
    for (const [name, size] of Object.entries(parts)) {
      const data = new Float32Array(count * size)
      const scale = name === 'position' ? radius : 1
      for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) data[i * size + k] = this.numbers[i * FLOATS + offset + k] * scale
      geometry.setAttribute(name, new BufferAttribute(data, size))
      offset += size
    }
    return geometry
  }
}

/** Cuts the crust, a portion of triangles at a time. `rows` is the number of triangles along a quarter of the way around. */
function* breakCrust(pieces: readonly Piece[], rows: number, radius: number): Generator<void, BufferGeometry> {
  const side = rows * 2
  const places: Vector3[] = []
  const paths: Vector3[] = []
  const owners: { best: number; first: number; second: number }[] = []
  for (let i = 0; i <= side; i++) {
    for (let k = 0; k <= side; k++) {
      const place = folded((k / side) * 2 - 1, (i / side) * 2 - 1)
      const path = strayed(place)
      let [best, first, second] = [0, Infinity, Infinity]
      for (const [n, { middle }] of pieces.entries()) {
        const range = path.distanceTo(middle)
        if (range < first) [best, first, second] = [n, range, first]
        else if (range < second) second = range
      }
      places.push(place)
      paths.push(path)
      owners.push({ best, first, second })
    }
    if (i % 24 === 23) yield
  }

  const crust = new Crust()
  const cornerOf = (i: number, piece: number): Corner => {
    const { best, first, second } = owners[i]
    const lead = piece === best ? second - first : first - paths[i].distanceTo(pieces[piece].middle)
    return { place: places[i], lead: lead - CRACK * 2 }
  }
  for (let i = 0; i < side; i++) {
    for (let k = 0; k < side; k++) {
      const a = i * (side + 1) + k
      const [b, c, d] = [a + 1, a + side + 1, a + side + 2]
      // The square is folded along its diagonals, so no triangle may lie across them.
      const isRising = k < rows === i < rows
      for (const triangle of isRising ? [[a, b, c], [b, d, c]] : [[a, b, d], [a, d, c]]) {
        for (const piece of new Set(triangle.map((corner) => owners[corner].best))) {
          const { polygon, cut } = trim(triangle.map((corner) => cornerOf(corner, piece)))
          if (polygon.length < 3) continue
          const { middle, away } = pieces[piece]
          crust.addFace(polygon, piece, away < Math.PI * 0.6)
          if (cut) crust.addEdge(cut, middle, piece)
        }
      }
    }
    if ((i + 1) % Math.max(1, Math.round(PORTION / side / 2)) === 0) yield
  }
  return crust.finish(radius)
}

/** Three points of a table for every piece: around what it turns, how, and where it drifts. */
function setLoose(pieces: readonly Piece[], hole: Vector3, radius: number): DataTexture {
  const dice = { randomState: 12 }
  const data = new Float32Array(PIECES * 3 * 4)
  const aside = () => new Vector3().copy(randomDirection(dice))
  for (const [i, { middle, away }] of pieces.entries()) {
    const isGone = away < HOLE
    const loose = Math.min(1, Math.max(0, (LOOSE - away) / (LOOSE - HOLE)))
    const hinge = isGone ? aside() : new Vector3().crossVectors(hole, middle).normalize()
    const angle = isGone ? randomBetween(dice, 0.6, 2.6) : loose ** 2 * randomBetween(dice, 0.3, 0.85) + randomBetween(dice, -0.004, 0.004)
    // Those above the hole have flown far, the others open around it like petals.
    const shift = isGone
      ? hole.clone().multiplyScalar(randomBetween(dice, 0.28, 1.15)).addScaledVector(aside(), 0.42).addScaledVector(middle, 0.25)
      : middle.clone().multiplyScalar(0.003 + loose ** 1.6 * randomBetween(dice, 0.1, 0.34))
    const spin = isGone ? randomBetween(dice, -0.02, 0.02) : 0
    const sway = isGone ? 0 : loose * 0.02
    data.set([...middle.clone().multiplyScalar(radius * (1 - THICKNESS / 2)).toArray(), spin], i * 4)
    data.set([...hinge.toArray(), angle], (PIECES + i) * 4)
    data.set([...shift.multiplyScalar(radius).toArray(), sway], (PIECES * 2 + i) * 4)
  }
  const table = new DataTexture(data, PIECES, 3, RGBAFormat, FloatType)
  table.minFilter = table.magFilter = NearestFilter
  table.needsUpdate = true
  return table
}

function createYolk(radius: number, color: Color, time: { value: number }): Mesh<SphereGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    uniforms: { uYolk: { value: color }, uTime: time },
    vertexShader: /* glsl */ `
      varying vec3 vPlace, vNormal, vWorld;
      void main() {
        vPlace = normal;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uYolk;
      uniform float uTime;
      varying vec3 vPlace, vNormal, vWorld;
      ${NOISE}
      void main() {
        float facing = max(dot(normalize(vNormal), normalize(-vWorld)), 0.0);
        // It still churns slowly and grows a skin where it cools.
        vec3 warp = vec3(noise(vPlace * 2.1 + uTime * 0.012), noise(vPlace * 2.1 + 9.0 - uTime * 0.01), noise(vPlace * 2.1 + 21.0));
        float churn = fbm(vPlace * 3.4 + warp * 1.5 + uTime * 0.008, 5);
        float skin = 1.0 - abs(noise(vPlace * 6.0 + warp * 2.6)) * 2.2;
        float heat = clamp(0.62 + churn * 1.1 - smoothstep(0.55, 1.0, skin) * 0.34, 0.0, 1.0);
        vec3 color = mix(uYolk * vec3(0.5, 0.2, 0.1), uYolk, smoothstep(0.15, 0.6, heat));
        color = mix(color, vec3(1.0, 0.86, 0.5), smoothstep(0.62, 1.0, heat));
        gl_FragColor = vec4(color * (0.35 + facing * 1.5) * (0.5 + heat * 1.1), 1.0);
        ${OUTPUT}
      }`,
  })
  return new Mesh(new SphereGeometry(radius * YOLK, 64, 40), material)
}

/** Light that spills out through the hole. */
function createSpill(radius: number, color: Color): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    uniforms: { uYolk: { value: color }, uStrength: { value: 0 } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vPoint;
      void main() {
        vPoint = position.xy;
        // Turned towards the viewer, whatever the planet does.
        vec3 middle = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), middle));
        vec3 up = normalize(cross(middle, across));
        float size = length(modelMatrix[0].xyz) * ${(radius * 1.25).toFixed(2)};
        gl_Position = projectionMatrix * viewMatrix * vec4(middle + (across * position.x + up * position.y) * size, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uYolk;
      uniform float uStrength;
      varying vec2 vPoint;
      void main() {
        float r = length(vPoint);
        float glow = exp(-r * r * 5.0) * 0.24 + exp(-r * 9.0) * 0.12;
        gl_FragColor = vec4(uYolk * glow * uStrength * (1.0 - smoothstep(0.7, 1.0, r)), 1.0);
        ${OUTPUT}
      }`,
  })
  const spill = new Mesh(new PlaneGeometry(2, 2), material)
  spill.frustumCulled = false
  spill.renderOrder = 1
  return spill
}

/** Ground in many pieces and whatever they no longer hide. It is cut bit by bit, before that only the yolk is there. */
export class BrokenGround {
  readonly crust: Mesh<BufferGeometry, ShaderMaterial>
  readonly parts: readonly Mesh[]
  done = false
  private readonly spill: Mesh<PlaneGeometry, ShaderMaterial>
  private readonly moves: DataTexture
  private readonly cutting: Generator<void, BufferGeometry>
  private readonly time = { value: 0 }
  private readonly out = new Vector3()

  /** `hole` points from the middle of the planet to where it broke. `finish` turns the common look of planets into one for a shell. */
  constructor(radius: number, hole: Vector3, yolk: Color, rows: number, finish: (extras: ShaderMaterial['uniforms']) => ShaderMaterial) {
    const pieces = scatter(hole)
    this.moves = setLoose(pieces, hole, radius)
    this.cutting = breakCrust(pieces, rows, radius)
    this.crust = new Mesh(new BufferGeometry(), finish({ uMoves: { value: this.moves }, uTime: this.time, uYolk: { value: yolk } }))
    this.crust.frustumCulled = false
    this.crust.visible = false
    this.spill = createSpill(radius, yolk)
    this.spill.position.copy(hole).multiplyScalar(radius * 0.86)
    this.parts = [this.crust, createYolk(radius, yolk, this.time), this.spill]
  }

  /** Cuts a few more pieces. */
  work(): void {
    if (this.done) return
    const { done, value } = this.cutting.next()
    if (!done || !value) return
    this.crust.geometry = value
    this.crust.visible = true
    this.done = true
  }

  /** `towards` points from the planet to the viewer. */
  update(time: number, towards: Vector3): void {
    this.time.value = time
    this.out.copy(this.spill.position).normalize().applyQuaternion(this.crust.parent?.quaternion ?? this.crust.quaternion)
    this.spill.material.uniforms.uStrength.value = Math.min(1, Math.max(0, this.out.dot(towards) * 1.3 + 0.25))
  }

  dispose(): void {
    this.moves.dispose()
  }
}
