import {
  AdditiveBlending,
  BackSide,
  type BufferAttribute,
  type BufferGeometry,
  Color,
  type DirectionalLight,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type PerspectiveCamera,
  PointLight,
  type Quaternion,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import type { HullId } from '../../../sim/types.ts'
import { OUTPUT } from '../../glsl.ts'
import { Lighting } from '../../lighting.ts'
import { LIGHT } from '../../palette.ts'
import type { SystemLight } from '../../space/index.ts'
import { createGlow } from '../finish/materials.ts'
import { HULL_VIEWS } from '../hulls/views.ts'
import type { Shipyard } from '../shipyard.ts'
import { buildCabin } from './cabins.ts'
import type { BridgeLayer } from './console.ts'
import { createDials } from './dials.ts'

// The captain's eyes are the origin here. Everything turns with the ship while the
// star stays put, so shadows of the windows sweep across the console in a turn.

/** Fractions from 0 to 1 shown on the console, left to right. */
export interface Readouts {
  shield: number
  speed: number
  energy: number
}

/** The tile with seams and screws was drawn for a hull. Up close everything on it has to be this much smaller. */
const DETAIL_SCALE = 5
/** Walls keep most of the sky away from what is inside. */
const INDOORS = 0.3
const ORIGIN = new Vector3()
/** Meters from the captain to the light that throws shadows of the windows, and half the width of the room. */
const LIGHT_REACH = 8
const ROOM = 2.6

export class Bridge {
  private readonly group = new Group()
  private readonly cabin = new Group()
  private readonly dials = createDials()
  private readonly glass: Mesh
  private readonly materials: Record<BridgeLayer, Material>
  private readonly lighting = new Lighting()
  private readonly glare = { uToStar: { value: new Vector3() }, uColor: { value: new Color() } }
  private hull: HullId | null = null

  constructor(scene: Scene, { finishes }: Pick<Shipyard, 'finishes'>, shadowSize: number) {
    this.materials = {
      soft: new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
      paint: finishes.paint(undefined, { shine: INDOORS, wear: 0.5 }),
      metal: finishes.paint(undefined, { metalness: 0.9, shine: INDOORS, contrast: 0.5, relief: 0.5 }),
      works: finishes.pipework({ shine: INDOORS }),
      glow: createGlow(new Color('#ffffff'), 1.6),
    }
    this.glass = createGlass(this.glare)
    if (shadowSize > 0) castShadows(this.lighting.star, shadowSize)
    this.lighting.addTo(scene)
    this.group.add(this.cabin, ...this.dials.map(({ mesh }) => mesh), createInstrumentLight())
    scene.add(this.group, this.glass)
  }

  /** Every hull has a bridge of its own. */
  moveInto(hull: HullId): void {
    if (hull === this.hull) return
    this.hull = hull
    for (const mesh of this.cabin.children.slice() as Mesh[]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    const cabin = buildCabin(hull)
    for (const layer of ['soft', 'paint', 'metal', 'works', 'glow'] as const) {
      if (!cabin.has(layer)) continue
      const mesh = new Mesh(cabin.take(layer, shrinkDetails), this.materials[layer])
      mesh.castShadow = mesh.receiveShadow = layer !== 'glow'
      this.cabin.add(mesh)
    }
  }

  setReadouts({ shield, speed, energy }: Readouts): void {
    for (const [i, value] of [shield, speed, energy].entries()) this.dials[i].value.value = value
  }

  /** Copies the main camera, but measures everything from the captain's eyes to stay precise. */
  update(camera: PerspectiveCamera, bridgeCamera: PerspectiveCamera, shipPosition: Vector3, shipTurn: Quaternion, light: SystemLight): void {
    if (!this.hull) return
    this.group.quaternion.copy(shipTurn)
    this.lighting.update(light, ORIGIN, LIGHT_REACH)
    this.glare.uToStar.value.copy(light.toStar)
    this.glare.uColor.value.copy(light.color).multiplyScalar(light.visible)
    const eye = HULL_VIEWS[this.hull].bridge.clone().applyQuaternion(shipTurn).add(shipPosition)
    bridgeCamera.position.subVectors(camera.position, eye)
    bridgeCamera.quaternion.copy(camera.quaternion)
    bridgeCamera.fov = camera.fov
    bridgeCamera.updateProjectionMatrix()
    this.glass.position.copy(bridgeCamera.position)
  }
}

function shrinkDetails(part: BufferGeometry): void {
  const details = part.getAttribute('uv1') as BufferAttribute
  for (let i = 0; i < details.count; i++) details.setXY(i, details.getX(i) * DETAIL_SCALE, details.getY(i) * DETAIL_SCALE)
}

function castShadows(light: DirectionalLight, shadowSize: number): void {
  light.castShadow = true
  light.shadow.mapSize.setScalar(shadowSize)
  light.shadow.bias = -0.002
  light.shadow.radius = 3
  const { camera } = light.shadow
  camera.left = camera.bottom = -ROOM
  camera.right = camera.top = ROOM
  camera.near = LIGHT_REACH - ROOM * 1.4
  camera.far = LIGHT_REACH + ROOM * 1.4
}

/** The instruments softly light the console, otherwise its shaded side would go black. */
function createInstrumentLight(): PointLight {
  const light = new PointLight(LIGHT.friend, 0.4, 3.2)
  light.position.set(0, -0.12, -0.5)
  return light
}

/** Barely visible, only catches the light when the captain looks towards the star. */
function createGlass(uniforms: { uToStar: { value: Vector3 }; uColor: { value: Color } }): Mesh {
  const material = new ShaderMaterial({
    uniforms,
    side: BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vRay = (modelMatrix * vec4(position, 0.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uToStar, uColor;
      varying vec3 vRay;
      void main() {
        float towards = max(dot(normalize(vRay), uToStar), 0.0);
        gl_FragColor = vec4(uColor * (pow(towards, 6.0) * 0.05 + pow(towards, 40.0) * 0.14), 1.0);
        ${OUTPUT}
      }`,
  })
  const glass = new Mesh(new SphereGeometry(5, 24, 16), material)
  glass.renderOrder = -1
  return glass
}
