import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector2,
  Vector3,
} from 'three'
import { PLANET_LOOKS } from '../../content/looks.ts'
import { PLACE_IDS, PLACES, PLANETS } from '../../sim/atlas.ts'
import type { PlanetId } from '../../sim/types.ts'
import { BrokenGround } from './broken-planet.ts'
import { HALO, RING, SURFACE, VERTEX } from './planet-shaders.ts'
import { createRingProfile } from './ring-profile.ts'
import type { PlanetMaps } from './surface-painter.ts'

const towards = new Vector3()

/** Whoever comes to see a broken planet looks into it from the side. */
function towardsVisitors(planet: PlanetId): Vector3 {
  const place = PLACE_IDS.find((id) => PLACES[id].planet === planet)
  const up = new Vector3(0, 1, 0)
  if (!place) return up
  const { x, y, z } = PLANETS[planet].position
  const ahead = new Vector3().copy(PLACES[place].position).sub(new Vector3(x, y, z)).normalize()
  const side = new Vector3().crossVectors(ahead, up).normalize()
  return ahead.multiplyScalar(0.72).addScaledVector(up, 0.5).addScaledVector(side, 0.48).normalize()
}

/** One planet as seen from anywhere in the system. Distances are in kilometers. */
export class PlanetView {
  readonly group = new Group()
  readonly id: PlanetId
  /** Only planets that something has cracked open. */
  readonly broken: BrokenGround | null
  private readonly body: Mesh | null
  private readonly uniforms

  /** `light` is the color of the star, `shellRows` how finely a broken planet is cut. */
  constructor(id: PlanetId, light: Color, maps: PlanetMaps, { anisotropy, shellRows }: { anisotropy: number; shellRows: number }) {
    this.id = id
    const { radius, axis, ring } = PLANETS[id]
    const { surface, air, glow, relief, seed, ring: dust, broken } = PLANET_LOOKS[id]
    const up = new Vector3(axis.x, axis.y, axis.z)
    this.uniforms = {
      uGround: { value: maps.ground },
      uRelief: { value: maps.relief },
      uProfile: { value: ring && dust ? createRingProfile(dust, seed, anisotropy) : (null as Texture | null) },
      uStar: { value: light.clone().multiplyScalar(1.5) },
      uToStar: { value: new Vector3() },
      uAir: { value: new Color(air.color) },
      uGlow: { value: new Color(glow) },
      uCenter: { value: this.group.position },
      uAxis: { value: up },
      uRing: { value: ring ? new Vector2(ring.inner, ring.outer) : new Vector2() },
      uRadius: { value: radius },
      uDensity: { value: air.density },
      uSlope: { value: relief },
      // Lava glows through the day, cities switch their lights off.
      uDayGlow: { value: surface === 'lava' ? 0.4 : 0 },
    }
    const { uniforms, group } = this
    group.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up))
    if (broken) {
      const uCrust = { value: broken.crust.map((color) => new Color(color)) }
      const hole = towardsVisitors(id).applyQuaternion(group.quaternion.clone().invert())
      this.body = null
      this.broken = new BrokenGround(radius, hole, new Color(broken.yolk), shellRows, (extras) =>
        new ShaderMaterial({ defines: { BROKEN: '' }, uniforms: { ...uniforms, uCrust, ...extras }, vertexShader: VERTEX, fragmentShader: SURFACE }),
      )
      group.add(...this.broken.parts)
    } else {
      this.broken = null
      this.body = new Mesh(new SphereGeometry(radius, 160, 80), new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: SURFACE }))
      const halo = new Mesh(
        new SphereGeometry(radius * 1.12, 96, 48),
        new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: HALO, transparent: true, depthWrite: false, blending: AdditiveBlending }),
      )
      halo.renderOrder = 1
      group.add(this.body, halo)
    }
    if (ring) {
      const disc = new Mesh(
        new RingGeometry(radius * ring.inner, radius * ring.outer, 256, 24).rotateX(-Math.PI / 2),
        new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: RING, transparent: true, depthWrite: false, side: DoubleSide }),
      )
      // The ring lies between the viewer and the glow of the air.
      disc.renderOrder = 2
      group.add(disc)
    }
  }

  wear(maps: PlanetMaps): void {
    this.uniforms.uGround.value = maps.ground
    this.uniforms.uRelief.value = maps.relief
  }

  /** `scale` enlarges planets on the map, where their true size would leave only dots. */
  update(viewer: Vector3, time: number, scale: number): void {
    const { position, radius } = PLANETS[this.id]
    const { group, uniforms } = this
    group.position.set(position.x - viewer.x, position.y - viewer.y, position.z - viewer.z)
    group.scale.setScalar(scale)
    uniforms.uRadius.value = radius * scale
    uniforms.uToStar.value.set(-position.x, -position.y, -position.z).normalize()
    if (this.body) this.body.rotation.y = time * 0.0008
    this.broken?.update(time, towards.copy(group.position).normalize().negate())
  }

  dispose(): void {
    this.uniforms.uProfile.value?.dispose()
    this.broken?.dispose()
    this.group.traverse((part) => {
      if (!(part instanceof Mesh)) return
      part.geometry.dispose()
      part.material.dispose()
    })
  }
}
