import type { MeshStandardMaterial, Texture, WebGLRenderer } from 'three'
import type { Quality } from '../../quality.ts'
import { type Coat, solidCoat } from './coat.ts'
import { createHullSurfaces } from './hull-maps.ts'
import { createHullMaterial, type HullFinish, LACQUERED, MACHINED } from './hull-paint.ts'
import { createGlass } from './materials.ts'

/** Every surface a machine can have. All ships and stations share them, so nothing is loaded twice. */
export interface Finishes {
  /** Painted armor. Without a coat every plate keeps the color it was built with. */
  paint(coat?: Coat, finish?: Partial<HullFinish>): MeshStandardMaterial
  /** Painted walls with rows of lit windows. */
  decks(coat?: Coat, finish?: Partial<HullFinish>): MeshStandardMaterial
  /** Bare metal. The exact tone comes from the parts themselves. */
  metal: MeshStandardMaterial
  /** Pipes, pumps and cables: whatever a gap in the armor reveals. */
  works: MeshStandardMaterial
  /** The same machinery in another light, for example inside a ship. */
  pipework(finish: Partial<HullFinish>): MeshStandardMaterial
  /** The same metal for parts that are drawn many times at once. One material serving both would have to change its shader back and forth. */
  swarmMetal: MeshStandardMaterial
  glass: MeshStandardMaterial
  /** Lets a surface from elsewhere take part in the reflections. */
  adopt<Surface extends MeshStandardMaterial>(material: Surface): Surface
  /** Everything reflects the clouds of the system it is in. */
  reflect(mirror: Texture): void
}

/** Skies are painted far darker than a photographer would measure them. Polished things need them brighter. */
const SKY_POWER = 3
const inSpace = (finish: HullFinish): HullFinish => ({ ...finish, shine: finish.shine * SKY_POWER })

export function createFinishes(renderer: WebGLRenderer, { hullSize }: Quality, sky: Texture): Finishes {
  const { armor, works, decks } = createHullSurfaces(renderer, hullSize)
  const bare = solidCoat(['#ffffff', '#ffffff', '#ffffff', '#ffffff'])
  const materials: MeshStandardMaterial[] = []
  let mirror = sky
  const keep = (material: MeshStandardMaterial): MeshStandardMaterial => {
    materials.push(material)
    return material
  }
  const metal = () => keep(createHullMaterial(armor, bare, inSpace({ ...MACHINED, relief: 0.5, contrast: 0.8 }), mirror))
  const pipework = (finish: Partial<HullFinish> = {}) => keep(createHullMaterial(works, bare, inSpace({ ...MACHINED, ...finish }), mirror))
  return {
    paint: (coat = bare, finish = {}) => keep(createHullMaterial(armor, coat, inSpace({ ...LACQUERED, ...finish }), mirror)),
    decks: (coat = bare, finish = {}) => keep(createHullMaterial(decks, coat, inSpace({ ...LACQUERED, ...finish }), mirror)),
    metal: metal(),
    works: pipework(),
    pipework,
    swarmMetal: metal(),
    glass: keep(createGlass(mirror)),
    adopt(material) {
      material.envMap = mirror
      keep(material)
      return material
    },
    reflect(next) {
      if (next === mirror) return
      mirror = next
      for (const material of materials) material.envMap = next
    },
  }
}
