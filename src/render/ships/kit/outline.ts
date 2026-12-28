import type { Spot } from './skin.ts'

// Ready-made outlines for plates.

/** Four corners between two positions along the body and two around it. */
export const patch = (u0: number, u1: number, v0: number, v1: number): Spot[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]

// Wings, fins and claws are blades. They are addressed by the span (0 at the root, 1 at the
// tip) and by the way around the section: 0 is the leading edge, -1 and 1 the trailing one.

/** The way around a blade that lies at the given share of its width. Negative shares are on the other side. */
const chordAt = (share: number): number => Math.sign(share) * Math.sqrt(Math.abs(share))

/** Between two joints of a blade, each given by its span at the front and at the back. */
export const between = ([a0, a1]: Spot, [b0, b1]: Spot, front: number, back: number): Spot[] => [
  [a0, chordAt(front)],
  [b0, chordAt(front)],
  [b1, chordAt(back)],
  [a1, chordAt(back)],
]
