import { Color, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import type { SpriteBatch } from '../../effects/sprites.ts'
import type { Finishes } from '../../ships/finish/finishes.ts'
import { createFacade } from './facade.ts'
import { buildFrame, HEARTH, windowless } from './frame.ts'
import { createCityLights } from './lights.ts'
import { drawPlan } from './plan.ts'
import { createHouse, createTowers } from './walls.ts'

export interface CityQuality {
  /** Share of the houses that are really there. */
  density: number
  /** Pieces of the largest ring. */
  segments: number
}

const LOOK = {
  walls: ['#2b2826', '#3d3732', '#1b1b20'],
  windows: ['#ffc27a', '#ffe9cc', '#8fd0ff'],
  flame: '#ff9a4a',
} as const

/** What burns in the middle of the city, between the crown and the widest tier. */
const MIDDLE = new Vector3(0, (HEARTH.from + HEARTH.to) / 2, 0)
const FLAME = new Color('#ffb768')
const WARM = new Color('#ffb765').multiplyScalar(2.6)
const COOL = new Color('#a9dcff').multiplyScalar(2.6)

/** The whole Chandelier. One of these is more than enough. */
export class CityView {
  readonly group = new Group()
  private readonly lights: ReturnType<typeof createCityLights>
  private readonly point = new Vector3()
  private time = 0

  constructor(finishes: Finishes, { density, segments }: CityQuality) {
    const facade = finishes.adopt(createFacade(LOOK, MIDDLE))
    const plan = drawPlan(density)
    for (const [i, shape] of createTowers().entries()) this.build(shape, facade, plan.towers.filter((lot) => lot.shape === i).map(({ at }) => at))
    this.build(createHouse(), facade, plan.houses)
    const { walls, steel, warm, cool } = buildFrame(segments)
    this.group.add(new Mesh(walls, facade), new Mesh(windowless(steel), facade))
    this.group.add(new Mesh(warm, new MeshBasicMaterial({ color: WARM })), new Mesh(cool, new MeshBasicMaterial({ color: COOL })))
    const flame = new Mesh(new SphereGeometry(270, 40, 24), new MeshBasicMaterial({ color: FLAME.clone().multiplyScalar(4) }))
    flame.position.copy(MIDDLE)
    this.lights = createCityLights(plan.tips, density)
    this.group.add(flame, this.lights)
  }

  private build(shape: Mesh['geometry'], material: Material, places: readonly Matrix4[]): void {
    const houses = new InstancedMesh(shape, material, places.length)
    for (const [i, place] of places.entries()) houses.setMatrixAt(i, place)
    houses.computeBoundingSphere()
    this.group.add(houses)
  }

  /** `pixels` is how many of them something fills that is as wide as it is far away. */
  update(dt: number, pixels: number, sprites: SpriteBatch): void {
    this.time += dt
    const { uTime, uPixels } = this.lights.material.uniforms
    uTime.value = this.time
    uPixels.value = pixels
    this.group.updateMatrixWorld()
    const breath = 1 + Math.sin(this.time * 0.7) * 0.05
    const middle = this.point.copy(MIDDLE).applyMatrix4(this.group.matrixWorld)
    sprites.glow(middle, 1500 * breath, FLAME, 0.7)
    sprites.glow(middle, 4400, FLAME, 0.16 * breath)
  }
}
