import { beads } from '../giant-shape.ts'
import { vec3 } from '../math.ts'
import type { Sphere } from '../types.ts'

/** Broken in two halves that drift apart. */
export const wreck: Sphere[] = [
  ...beads(vec3(-20, 0, -250), vec3(-8, 6, -52), 30, 38),
  ...beads(vec3(26, -34, 62), vec3(74, -52, 236), 38, 34),
]
