import { normalize, scale, vec3 } from '../math.ts'
import { EMPTY, type PlaceSpec } from './system.ts'

// The black hole in the core of the galaxy, where all gates used to meet. No drive
// works this close to it. The only way in leads through the gate in the harbor.

export const places = {
  graveyard: {
    ...EMPTY,
    // The hole stands to the right of the lair and lights it from the side.
    position: scale(normalize(vec3(-0.62, -0.2, 0.76)), 1000),
    arrival: { position: vec3(0, 60, 0), heading: vec3(0, 0, -1) },
    danger: 8,
    landmarks: [{ kind: 'gate', position: vec3(0, 60, 800), heading: vec3(0, 0, -1) }],
    lair: { position: vec3(0, 120, -3000), heading: vec3(0, 0, 1) },
  },
} satisfies Record<string, PlaceSpec>
