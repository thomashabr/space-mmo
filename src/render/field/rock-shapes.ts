import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { type Crystal, cubes, type Step } from '../../sim/stones/cubes.ts'
import { type Stone, STONES } from '../../sim/stones/index.ts'
import { type Shard, shards } from '../../sim/stones/shards.ts'
import type { StoneKind } from '../../sim/types.ts'

// Turns the stones of the rules into triangles. Every corner also knows how deep it lies:
// 0 is the outside, 1 the bottom of a hollow or the raw back of a shard. Ore gathers there.

/** Corners shaped before the next frame gets its turn. */
const PORTION = 4000

/** Hollows lie between these shares of the radius. */
const HOLLOW = { from: 0.86, to: 0.64 }

/** Balls of evenly spread triangles. All stones with the same detail are carved from the same one. */
const balls = new Map<number, BufferGeometry>()

function ballOf(detail: number): BufferGeometry {
  const known = balls.get(detail)
  if (known) return known
  const raw = new IcosahedronGeometry(1, detail)
  raw.deleteAttribute('uv')
  raw.deleteAttribute('normal')
  const ball = mergeVertices(raw)
  balls.set(detail, ball)
  return ball
}

function* sculpt({ surface, proportions }: Stone, detail: number): Generator<void, BufferGeometry> {
  const ball = ballOf(detail)
  const directions = ball.getAttribute('position')
  const places = new Float32Array(directions.count * 3)
  const depths = new Float32Array(directions.count)
  const p = new Vector3()
  for (let i = 0; i < directions.count; i++) {
    p.fromBufferAttribute(directions, i).normalize()
    const reach = surface(p.x, p.y, p.z)
    places.set([p.x * reach * proportions.x, p.y * reach * proportions.y, p.z * reach * proportions.z], i * 3)
    depths[i] = Math.min(1, Math.max(0, (HOLLOW.from - reach) / (HOLLOW.from - HOLLOW.to)))
    if (i % PORTION === PORTION - 1) yield
  }
  const geometry = new BufferGeometry()
  geometry.index = ball.index
  geometry.setAttribute('position', new BufferAttribute(places, 3))
  geometry.setAttribute('aDeep', new BufferAttribute(depths, 1))
  geometry.computeVertexNormals()
  return geometry
}

/** Triangles between rings of points, from the first ring to the last one. */
function lathe(rings: readonly Vector3[][], depth: number, isSharp: boolean): BufferGeometry {
  const around = rings[0].length
  const index: number[] = []
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let i = 0; i < around; i++) {
      const [a, b] = [ring * around + i, ring * around + ((i + 1) % around)]
      index.push(a, b, a + around, b, b + around, a + around)
    }
  }
  let geometry = new BufferGeometry().setFromPoints(rings.flat()).setIndex(index)
  if (isSharp) geometry = geometry.toNonIndexed()
  geometry.computeVertexNormals()
  geometry.setAttribute('aDeep', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(depth), 1))
  return isSharp ? geometry : geometry.toNonIndexed()
}

/** Where a shard has its corners. Without them it would look different from every distance. */
function cornersOf(edgeAt: Shard['edgeAt']): number[] {
  const steps = 720
  const at = (i: number) => (i / steps) * Math.PI * 2 - Math.PI
  const reach = Array.from({ length: steps }, (_, i) => edgeAt(at(i)))
  const isCorner = (_: number, i: number) => [-9, -5, -2, -1, 1, 2, 5, 9].every((k) => reach[i] >= reach[(i + k + steps) % steps])
  return reach.map((_, i) => i).filter((i) => isCorner(0, i)).map(at)
}

/** Glaze never ends in a sharp edge. */
const ROUNDED = 0.985

/** Cuts a piece of porcelain along its broken edge. */
function cutShard({ edgeAt, thickness, bend }: Shard, detail: number): BufferGeometry {
  const around = Math.max(7, Math.round(detail * 3.2))
  const angles = [...Array.from({ length: around }, (_, i) => (i / around) * Math.PI * 2 - Math.PI), ...cornersOf(edgeAt)].toSorted((a, b) => a - b)
  const count = Math.max(1, Math.round(detail / 9))
  const ringAt = (share: number, side: number) =>
    angles.map((angle) => {
      const reach = edgeAt(angle) * share
      return new Vector3(Math.cos(angle) * reach, side * thickness - bend * reach * reach, Math.sin(angle) * reach)
    })
  const shares = Array.from({ length: count + 1 }, (_, i) => (i / count) * ROUNDED)
  return mergeGeometries([
    lathe([...shares.map((share) => ringAt(share, 1)), ringAt(1, 0.7)], 0, false),
    lathe([ringAt(1, 0.7), ringAt(0.992, 0), ringAt(1, -0.8)], 0.6, true),
    lathe([ringAt(1, -0.8), ...shares.map((share) => ringAt(share, -1)).toReversed()], 1, false),
  ])
}

/** Builds a cube face by face and step by step. */
function buildCube({ faces, proportions }: Crystal, stepsOf: (stairs: readonly Step[]) => readonly Step[]): BufferGeometry {
  const places: number[] = []
  const depths: number[] = []
  const deepest = Math.min(...faces.flat().map(({ height }) => height))
  const stretch = [proportions.x, proportions.y, proportions.z]
  const depthOf = ({ height }: Step) => (faces[0][0].height - height) / (faces[0][0].height - deepest)
  for (const [face, all] of faces.entries()) {
    const stairs = stepsOf(all)
    const axis = face >> 1
    const side = face & 1 ? -1 : 1
    const point = (b: number, c: number, height: number): number[] => {
      const place = [0, 0, 0]
      place[axis] = side * height * stretch[axis]
      place[(axis + 1) % 3] = b * stretch[(axis + 1) % 3]
      place[(axis + 2) % 3] = c * stretch[(axis + 2) % 3]
      return place
    }
    /** A frame between two squares, which may lie at different heights. */
    const frame = (outer: Step, inner: Step) => {
      const [wide, narrow] = [outer.out * outer.height, inner.out * inner.height]
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
      for (const [i, [b, c]] of corners.entries()) {
        const [nb, nc] = corners[(i + 1) % 4]
        const [p, q] = [point(b * wide, c * wide, outer.height), point(nb * wide, nc * wide, outer.height)]
        const [r, s] = [point(nb * narrow, nc * narrow, inner.height), point(b * narrow, c * narrow, inner.height)]
        for (const corner of side > 0 ? [p, q, r, p, r, s] : [p, r, q, p, s, r]) places.push(...corner)
        const [high, low] = [depthOf(outer), depthOf(inner)]
        depths.push(...(side > 0 ? [high, high, low, high, low, low] : [high, low, high, high, low, low]))
      }
    }
    for (const [i, step] of stairs.entries()) {
      const next = stairs[i + 1]
      const end = { out: next?.out ?? 0, height: step.height }
      frame(step, end)
      if (next) frame(end, next)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
  geometry.setAttribute('aDeep', new BufferAttribute(new Float32Array(depths), 1))
  geometry.computeVertexNormals()
  return geometry
}

/** From afar nobody counts the steps of a cube. */
function stepsFor(detail: number): (stairs: readonly Step[]) => readonly Step[] {
  if (detail > 9) return (stairs) => stairs
  if (detail > 2) return (stairs) => [stairs[0], stairs[Math.ceil(stairs.length / 2)]]
  return (stairs) => [stairs[0]]
}

function* shape(kind: StoneKind, stone: number, detail: number): Generator<void, BufferGeometry> {
  if (kind === 'shards') return cutShard(shards.stones[stone], detail)
  if (kind === 'cubes') return buildCube(cubes.stones[stone], stepsFor(detail))
  return yield* sculpt(STONES[kind].stones[stone], detail)
}

/** All stones of a kind, each of them in versions from the finest to the coarsest. Takes a while, so it is done in portions. */
export function* shapeStones(kind: StoneKind, details: readonly number[]): Generator<void, BufferGeometry[][]> {
  const stones: BufferGeometry[][] = []
  for (const stone of STONES[kind].stones.keys()) {
    const versions: BufferGeometry[] = []
    for (const detail of details) {
      versions.push(yield* shape(kind, stone, detail))
      yield
    }
    stones.push(versions)
  }
  return stones
}

/** A single stone, for small things that need no other versions. */
export function shapePebble(kind: StoneKind, detail: number): BufferGeometry {
  const shaping = shape(kind, 0, detail)
  for (;;) {
    const { done, value } = shaping.next()
    if (done && value) return value
  }
}
