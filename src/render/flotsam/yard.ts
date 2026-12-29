import { type BufferGeometry, Color, DoubleSide, type Material, type MeshStandardMaterial } from 'three'
import { TEETH } from '../../sim/flotsam/wheels.ts'
import type { FlotsamKind } from '../../sim/types.ts'
import { solidCoat } from '../ships/finish/coat.ts'
import type { Finishes } from '../ships/finish/finishes.ts'
import { MACHINED } from '../ships/finish/hull-paint.ts'
import { createGlow } from '../ships/finish/materials.ts'
import { coarse, coarsened, LAMP_POWER, type Shapes, shapesOf, solidsOf } from '../ships/dressing.ts'
import type { HullBox } from '../ships/hulls/fittings.ts'
import { remember } from '../ships/remember.ts'
import { type LargeCoat, WRECK_COAT } from '../structures/coats.ts'
import { type CastFinish, castSheets, createCast } from './cast.ts'
import type { FlotsamModel, FlotsamPart } from './model.ts'
import { buildBell, createDandelionSurface, createFeatherSurface, shapeDandelion, shapeFeather } from './models/birdcage.ts'
import { paintChina } from './models/china-pattern.ts'
import { buildSpoon, createChinaSurface, shapePlate, shapeTeacup, shapeTeapot } from './models/china.ts'
import { buildWheel, wheelReach } from './models/clockwork.ts'
import { createJellySurface, createMantaSurface, shapeJelly, shapeManta } from './models/creatures.ts'
import { buildBow, buildRim, buildStern } from './models/hulks.ts'
import { createIceSurface, FLAKES, shapeNucleus, shapeSnowflake } from './models/ice.ts'
import { buildBottle, createBottleGlass, createLanternSurface, shapeLantern } from './models/keepsakes.ts'
import { buildCrate, buildFuelCluster, buildFuelTank, buildPod, buildSatellite, buildTankCrate } from './models/lost.ts'
import { reachOf } from './sheets.ts'

/** Something put together from many parts, either plated like a ship or cast in one piece. */
interface Machine {
  build: (() => HullBox)[]
  look: LargeCoat | CastFinish
  /** Its farthest point, if it has to fit exactly. */
  reach?: (variant: number) => number
}

/** Something with a surface of its own. `shape` gets 1 for a close look and 0 for a distant one. */
interface Growth {
  shapes: ((detail: number) => BufferGeometry)[]
  surface: () => MeshStandardMaterial
  /** Whoever wears the same surface shares it. */
  name: string
  order: number
}

/** From afar everything is rounded off to a grid with this many cells from the middle to the farthest point. */
const FAR_CELLS = 26

/** The color of a single thing takes the place of the first color. */
const TINTED = '#ffffff'

const MACHINES: Partial<Record<FlotsamKind, Machine>> = {
  crate: { build: [buildCrate, buildTankCrate], look: { colors: [TINTED, '#cfc9ba', '#ece8de', '#22252a'], finish: { roughness: 1.05, wear: 0.95, grime: 1, lamps: 0 } } },
  satellite: { build: [buildSatellite], look: { colors: [TINTED, '#9aa1a6', '#1c2f66', '#22262b'], finish: { roughness: 0.55, metalness: 0.4, shine: 1.5, wear: 0.4, lamps: 0 } } },
  fuel: { build: [buildFuelTank, buildFuelCluster], look: { colors: [TINTED, '#a8b2b6', '#ff6a1f', '#17191c'], finish: { roughness: 0.85, wear: 0.9, lamps: 0 } } },
  pod: { build: [buildPod], look: { colors: [TINTED, '#8f979c', '#2f8fd0', '#22262b'], finish: { roughness: 0.9, wear: 0.9, lamps: 0 } } },
  hulk: { build: [buildBow, buildStern, buildRim], look: { colors: [TINTED, '#8b8272', '#46618c', '#3b352f'], finish: WRECK_COAT.finish } },
  gear: { build: TEETH.map((teeth) => () => buildWheel(teeth)), look: { colors: [TINTED, '#7d6231', '#d9b26a', '#2a241c'], patina: '#1d1712', age: 0.32, metalness: 1, roughness: 0.42, shine: 4, dents: 0.5 }, reach: (variant) => wheelReach(TEETH[variant]) },
  bell: { build: [buildBell], look: { colors: [TINTED, '#d9ab5c', '#e8c888', '#4a3420'], patina: '#3f8f78', age: 0.42, metalness: 1, roughness: 0.34, shine: 4.4, dents: 0.35 } },
  bottle: { build: [buildBottle], look: { colors: [TINTED, '#0f5f78', '#b98a5a', '#5a3219'], patina: '#000000', age: 0, metalness: 0, roughness: 0.55, shine: 2, dents: 0 } },
  spoon: { build: [buildSpoon], look: { colors: [TINTED, TINTED, TINTED, TINTED], patina: '#2b2730', age: 0.16, metalness: 1, roughness: 0.2, shine: 4.6, dents: 0.12 } },
}

const GROWTHS: Partial<Record<FlotsamKind, Growth>> = {
  jelly: { shapes: [shapeJelly], surface: createJellySurface, name: 'jelly', order: 4 },
  manta: { shapes: [shapeManta], surface: createMantaSurface, name: 'manta', order: 0 },
  comet: { shapes: [(detail) => shapeNucleus(detail ? 22 : 7)], surface: createIceSurface, name: 'ice', order: 3 },
  snowflake: { shapes: Array.from({ length: FLAKES }, (_, kind) => (detail: number) => (detail ? shapeSnowflake(kind) : coarse(shapeSnowflake(kind), 1 / FAR_CELLS))), surface: createIceSurface, name: 'ice', order: 3 },
  lantern: { shapes: [shapeLantern], surface: createLanternSurface, name: 'lantern', order: 0 },
  feather: { shapes: [shapeFeather], surface: createFeatherSurface, name: 'feather', order: 0 },
  dandelion: { shapes: [shapeDandelion], surface: createDandelionSurface, name: 'dandelion', order: 4 },
  teacup: { shapes: [shapeTeacup], surface: () => createChinaSurface(paintChina()), name: 'china', order: 0 },
  plate: { shapes: [shapePlate], surface: () => createChinaSurface(paintChina()), name: 'china', order: 0 },
  teapot: { shapes: [shapeTeapot], surface: () => createChinaSurface(paintChina()), name: 'china', order: 0 },
}

/** How many different ones there are of a kind. */
export const variantsOf = (kind: FlotsamKind): number => MACHINES[kind]?.build.length ?? GROWTHS[kind]?.shapes.length ?? 0

/** Something that only has to be shaded before it can be drawn. */
export interface Blank {
  solids: BufferGeometry[]
  finish(): FlotsamModel
}

/** Builds whatever floats around, shortly before somebody gets to see it. */
export class FlotsamYard {
  private readonly finishes: Finishes
  private readonly coats = new Map<string, Partial<Record<'paint' | 'decks', Material>>>()
  private readonly surfaces = new Map<string, MeshStandardMaterial>()
  private readonly metal: Material
  private readonly works: Material
  private readonly lamps = createGlow(new Color('#ffffff'), LAMP_POWER)
  private readonly glass: Material

  constructor(finishes: Finishes) {
    this.finishes = finishes
    this.metal = dyed(finishes.paint(undefined, { ...MACHINED, relief: 0.5, contrast: 0.8 }))
    this.works = dyed(finishes.pipework({}))
    this.glass = finishes.adopt(createBottleGlass())
  }

  draft(kind: FlotsamKind, variant: number): Blank {
    const machine = MACHINES[kind]
    if (machine) return this.draftMachine(kind, machine, variant)
    const growth = GROWTHS[kind]
    if (!growth) throw new Error(`Nobody knows how to build a ${kind}.`)
    return { solids: [], finish: () => this.grow(growth, variant) }
  }

  private draftMachine(kind: FlotsamKind, { build, look, reach }: Machine, variant: number): Blank {
    const box = build[variant]()
    const shapes = shapesOf(box)
    const solids = solidsOf(shapes)
    // Only the first color of a coat is dyed. Bare metal wears none, so it says that it wears the second one.
    for (const layer of ['metal', 'works'] as const) (shapes[layer]?.getAttribute('aSwatch').array as Float32Array | undefined)?.fill(1)
    const farthest = reach?.(variant) ?? reachOf(solids)
    const far = coarsened(box, shapes, farthest / FAR_CELLS)
    return { solids, finish: () => ({ parts: this.dress(shapes, far, kind, look), reach: farthest }) }
  }

  private dress(near: Shapes, far: Shapes, kind: FlotsamKind, look: LargeCoat | CastFinish): FlotsamPart[] {
    const { paint, decks } = remember(this.coats, kind, () => ('patina' in look ? { paint: this.finishes.adopt(createCast(look)) } : this.plate(look)))
    if ('patina' in look) {
      for (const layer of ['paint', 'glass'] as const) {
        const sheets = near[layer] && castSheets(near[layer])
        for (const shape of [near[layer], far[layer]]) if (shape && sheets) shape.setAttribute('aSheet', sheets)
      }
    }
    const materials: Partial<Record<keyof Shapes, Material>> = { paint, decks, metal: this.metal, works: this.works, glow: this.lamps, glass: this.glass }
    return (Object.entries(materials) as [keyof Shapes, Material][]).flatMap(([layer, material]) => {
      const shape = near[layer]
      return shape ? [{ near: shape, far: far[layer] ?? null, material, isLamp: layer === 'glow', order: layer === 'glass' ? 5 : 0 }] : []
    })
  }

  private plate({ colors, finish }: LargeCoat): Record<'paint' | 'decks', Material> {
    const coat = solidCoat(colors)
    return { paint: dyed(this.finishes.paint(coat, finish)), decks: dyed(this.finishes.decks(coat, finish)) }
  }

  private grow({ shapes, surface, name, order }: Growth, variant: number): FlotsamModel {
    const material = remember(this.surfaces, name, () => this.finishes.adopt(surface()))
    return { parts: [{ near: shapes[variant](1), far: shapes[variant](0), material, isLamp: false, order }], reach: 1 }
  }
}

/**
 * Lets the color of a single thing replace the first color of its coat and leaves the others
 * alone. Hulls are closed, but pieces of them show their inside.
 */
function dyed(material: MeshStandardMaterial): MeshStandardMaterial {
  const prepare = material.onBeforeCompile
  material.side = DoubleSide
  material.onBeforeCompile = (shader, renderer) => {
    prepare.call(material, shader, renderer)
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nif (aSwatch > 0.5) vColor = vec4(color, 1.0);')
  }
  material.customProgramCacheKey = () => 'hull dyed'
  return material
}
