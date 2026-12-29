import type { BufferGeometry, Material, Vector3, WebGLRenderer } from 'three'
import { bakeOcclusion } from '../ships/finish/occlusion.ts'
import { Assembly } from '../ships/kit/assembly.ts'
import type { PlateStyle } from '../ships/kit/plate.ts'

// Giants and landmarks: the same way of building as ships, only a hundred times larger.

export type StructureLayer = 'paint' | 'metal' | 'glow'

/** A piece of a large body that can break off and drift away on its own. */
export type Section = Assembly<StructureLayer>

export const createSection = (): Section => new Assembly<StructureLayer>()

export interface SectionPart {
  geometry: BufferGeometry
  material: Material
}

export interface SectionShape {
  parts: SectionPart[]
  /** What is left of them from a certain distance on, in meters, the closest first. */
  far?: { from: number; parts: SectionPart[] }[]
  /** Middle and size, for the flight after it breaks off. */
  middle: Vector3
  radius: number
}

/** Seams and screws of a small ship would blur into noise on a hull this large. */
const DETAIL_SCALE = 1.6

/** Armor as thick as a wall. */
export const HEAVY: Partial<PlateStyle> = { lift: 1, depth: 2.2, gap: 0.3, bevel: 0.32, cut: 2.4, worn: 1.5, step: 10 }

export interface Coating {
  coat: Material
  metal: Material
  glow: Material
}

/** Turns boxes of parts into shapes ready to be drawn. All sections shade each other. */
export function finishStructure(renderer: WebGLRenderer, sections: readonly Section[], { coat, metal, glow }: Coating): SectionShape[] {
  const materials: Record<StructureLayer, Material> = { paint: coat, metal, glow }
  const layers: StructureLayer[] = ['paint', 'metal', 'glow']
  const shapes = sections.map((section) =>
    layers.filter((layer) => section.has(layer)).map((layer) => ({ layer, geometry: enlargeDetails(section.take(layer), DETAIL_SCALE) })),
  )
  bakeOcclusion(
    renderer,
    shapes.flat().filter(({ layer }) => layer !== 'glow').map(({ geometry }) => geometry),
  )
  return shapes.map((parts) => {
    const largest = parts[0].geometry
    largest.computeBoundingSphere()
    const { center, radius } = largest.boundingSphere!
    return { parts: parts.map(({ layer, geometry }) => ({ geometry, material: materials[layer] })), middle: center.clone(), radius }
  })
}

export function enlargeDetails(geometry: BufferGeometry, scale: number): BufferGeometry {
  const details = geometry.getAttribute('uv1')
  for (let i = 0; i < details.count; i++) details.setXY(i, details.getX(i) / scale, details.getY(i) / scale)
  return geometry
}
