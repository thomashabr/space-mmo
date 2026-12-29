// A hull of half a million triangles is only worth it from close by. From farther away its
// parts are rounded off to a grid: bevels and grooves smaller than a cell disappear, and
// what is left still uses corners of the original, so it takes hardly any memory.

/** Cells to each side of the middle that a key has room for. */
const REACH = 1024
/** Faces that look in a different direction keep corners of their own, otherwise edges would look like rubber. */
const FACINGS = 27

/** One of 27 directions, three steps along each axis. */
const facingOf = (x: number, y: number, z: number): number => (Math.round(x * 1.3) + 1) * 9 + (Math.round(y * 1.3) + 1) * 3 + Math.round(z * 1.3) + 1

/**
 * `starts` tells where each part begins and where the last one ends. Parts never grow
 * together, because each of them may have a color of its own.
 */
export function simplify(positions: ArrayLike<number>, normals: ArrayLike<number>, starts: readonly number[], cell: number): number[] {
  const corners: number[] = []
  const known = new Map<number, number>()
  const spots = [0, 0, 0]
  const stand = [0, 0, 0]
  for (let part = 0; part + 1 < starts.length; part++) {
    known.clear()
    for (let first = starts[part]; first < starts[part + 1]; first += 3) {
      for (let k = 0; k < 3; k++) {
        const i = first + k
        const at = i * 3
        const [x, y, z] = [0, 1, 2].map((axis) => Math.round(positions[at + axis] / cell) + REACH)
        spots[k] = (x * 2 * REACH + y) * 2 * REACH + z
        const key = spots[k] * FACINGS + facingOf(normals[at], normals[at + 1], normals[at + 2])
        const twin = known.get(key)
        stand[k] = twin ?? i
        if (twin === undefined) known.set(key, i)
      }
      if (spots[0] !== spots[1] && spots[1] !== spots[2] && spots[2] !== spots[0]) corners.push(stand[0], stand[1], stand[2])
    }
  }
  return corners
}
