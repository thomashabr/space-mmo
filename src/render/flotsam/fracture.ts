import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import type { Dice } from '../ships/kit/dice.ts'
import type { CopyPart } from './copies.ts'
import type { FlotsamModel } from './model.ts'

/** A piece of something that broke. It keeps its place in the whole, so `middle` tells where it was. */
export interface Fragment {
  middle: Vector3
  parts: CopyPart[]
}

/** One number for each corner of a face. As a place on the face they are the shares of its corners and add up to one. */
type Triple = readonly [number, number, number]

/** Places tried for every crack. The one farthest from all others wins, so that pieces get similar in size. */
const TRIES = 10
const FACE: Triple[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

const cornerAt = (shape: BufferGeometry, face: number, corner: number): number => shape.index?.getX(face * 3 + corner) ?? face * 3 + corner
const facesOf = (shape: BufferGeometry): number => (shape.index?.count ?? shape.getAttribute('position').count) / 3
const cornersOf = (shape: BufferGeometry, face: number): Triple => [cornerAt(shape, face, 0), cornerAt(shape, face, 1), cornerAt(shape, face, 2)]

function chooseHearts(shape: BufferGeometry, count: number, dice: Dice): Vector3[] {
  const position = shape.getAttribute('position')
  const hearts: Vector3[] = []
  const faces = facesOf(shape)
  const middleOf = (face: number): Vector3 => cornersOf(shape, face).reduce((sum, corner) => sum.add(new Vector3().fromBufferAttribute(position, corner)), new Vector3()).divideScalar(3)
  const gapTo = (spot: Vector3): number => hearts.reduce((least, heart) => Math.min(least, heart.distanceToSquared(spot)), Number.POSITIVE_INFINITY)
  while (hearts.length < count) {
    const spots = Array.from({ length: TRIES }, () => middleOf(Math.floor(dice() * faces)))
    hearts.push(spots.reduce((best, spot) => (gapTo(spot) > gapTo(best) ? spot : best)))
  }
  return hearts
}

/** Cuts off what is on the wrong side of a crack. `lead` tells how far each corner of the face is on the right side. */
function cut(outline: Triple[], lead: Triple): Triple[] {
  const sideOf = (at: Triple): number => at[0] * lead[0] + at[1] * lead[1] + at[2] * lead[2]
  const kept: Triple[] = []
  outline.forEach((from, i) => {
    const to = outline[(i + 1) % outline.length]
    const [before, after] = [sideOf(from), sideOf(to)]
    if (before >= 0) kept.push(from)
    if (before >= 0 === after >= 0) return
    const way = before / (before - after)
    kept.push([from[0] + (to[0] - from[0]) * way, from[1] + (to[1] - from[1]) * way, from[2] + (to[2] - from[2]) * way])
  })
  return kept
}

/** The part of a face that is closer to one heart than to all others. `reach` tells how far each of its corners is from each of them. */
function claim(heart: number, reach: number[][]): Triple[] {
  let outline = FACE
  for (let other = 0; other < reach[0].length && outline.length > 2; other++) {
    if (other !== heart) outline = cut(outline, [reach[0][other] - reach[0][heart], reach[1][other] - reach[1][heart], reach[2][other] - reach[2][heart]])
  }
  return outline
}

/** Corners that a model gets along its cracks. */
class Seams {
  private readonly shape: BufferGeometry
  private readonly first: number
  private readonly corners: { face: Triple; at: Triple }[] = []

  constructor(shape: BufferGeometry) {
    this.shape = shape
    this.first = shape.getAttribute('position').count
  }

  /** Returns the number of the new corner, or that of the old one it falls on. */
  add(face: Triple, at: Triple): number {
    const old = at.indexOf(1)
    if (old >= 0) return face[old]
    return this.first + this.corners.push({ face, at }) - 1
  }

  /** All corners of the model, followed by those along the cracks. */
  sew(): [name: string, attribute: BufferAttribute][] {
    return Object.entries(this.shape.attributes)
      .filter((entry): entry is [string, BufferAttribute] => entry[0] !== 'aLife')
      .map(([name, { array, itemSize, normalized }]) => {
        const longer = new (array.constructor as new (length: number) => typeof array)((this.first + this.corners.length) * itemSize)
        longer.set(array)
        const isWhole = !(array instanceof Float32Array)
        this.corners.forEach(({ face, at }, i) => {
          for (let k = 0; k < itemSize; k++) {
            const value = face.reduce((sum, corner, c) => sum + array[corner * itemSize + k] * at[c], 0)
            longer[(this.first + i) * itemSize + k] = isWhole ? Math.round(value) : value
          }
        })
        return [name, new BufferAttribute(longer, itemSize, normalized)]
      })
  }
}

/**
 * Breaks a model along the lines that are equally far from two of its hearts. All pieces
 * share the corners of the whole, so they look exactly like the part of it they were.
 */
export function fracture({ parts }: FlotsamModel, count: number, dice: Dice): Fragment[] {
  const hearts = chooseHearts(parts[0].near, count, dice)
  const pieces = hearts.map(() => ({ sum: new Vector3(), corners: 0, parts: [] as CopyPart[] }))
  const spots = [new Vector3(), new Vector3(), new Vector3()] as const

  for (const { near, material, isLamp, order } of parts) {
    const position = near.getAttribute('position')
    const seams = new Seams(near)
    const corners: number[][] = hearts.map(() => [])
    for (let index = 0; index < facesOf(near); index++) {
      const face = cornersOf(near, index)
      const reach = spots.map((spot, i) => {
        spot.fromBufferAttribute(position, face[i])
        return hearts.map((heart) => heart.distanceToSquared(spot))
      })
      const owners = reach.map((all) => all.indexOf(Math.min(...all)))
      const isWhole = owners[0] === owners[1] && owners[1] === owners[2]
      hearts.forEach((_, i) => {
        if (isWhole && i !== owners[0]) return
        const outline = isWhole ? FACE : claim(i, reach)
        if (outline.length < 3) return
        const numbers = outline.map((at) => seams.add(face, at))
        for (let k = 2; k < numbers.length; k++) corners[i].push(numbers[0], numbers[k - 1], numbers[k])
        for (const at of outline) spots.forEach((spot, k) => pieces[i].sum.addScaledVector(spot, at[k]))
        pieces[i].corners += outline.length
      })
    }
    const attributes = seams.sew()
    corners.forEach((own, i) => {
      if (own.length === 0) return
      const geometry = new BufferGeometry()
      for (const [name, attribute] of attributes) geometry.setAttribute(name, attribute)
      pieces[i].parts.push({ geometry: geometry.setIndex(new BufferAttribute(new Uint32Array(own), 1)), material, isLamp, order })
    })
  }
  return pieces.filter(({ corners }) => corners > 0).map((piece) => ({ middle: piece.sum.divideScalar(piece.corners), parts: piece.parts }))
}
