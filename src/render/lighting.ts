import { Color, DirectionalLight, HemisphereLight, type Object3D, Vector3 } from 'three'
import type { SystemLight } from './space/index.ts'

const STAR_STRENGTH = 5.6
const SHINE_STRENGTH = 2.4

/** The same light for standard materials and for hand-written shaders. */
export class Lighting {
  readonly uniforms = {
    uToStar: { value: new Vector3(0, 0, 1) },
    uStar: { value: new Color() },
    uToPlanet: { value: new Vector3(0, -1, 0) },
    uShine: { value: new Color() },
    uFill: { value: new Color() },
  }
  readonly star = new DirectionalLight(0xffffff, STAR_STRENGTH)
  readonly shine = new HemisphereLight(0, 0, 1)

  addTo(scene: Object3D): void {
    scene.add(this.star, this.star.target, this.shine)
  }

  /** `reach` is how far from the ship the light stands. Only its shadow cares. */
  update({ toStar, color, strength, visible, fill, toPlanet, shine }: SystemLight, around: Vector3, reach: number): void {
    const { uniforms, star } = this
    star.color.copy(color)
    star.intensity = STAR_STRENGTH * strength * visible
    star.target.position.copy(around)
    star.position.copy(around).addScaledVector(toStar, reach)
    // A hemisphere light shines from its own position, which makes it a cheap glowing planet.
    this.shine.position.copy(toPlanet)
    this.shine.color.copy(shine).multiplyScalar(SHINE_STRENGTH).add(fill)
    this.shine.groundColor.copy(fill)

    uniforms.uToStar.value.copy(toStar)
    uniforms.uStar.value.copy(color).multiplyScalar(star.intensity / Math.PI)
    uniforms.uToPlanet.value.copy(toPlanet)
    uniforms.uShine.value.copy(shine).multiplyScalar(SHINE_STRENGTH / Math.PI)
    uniforms.uFill.value.copy(fill).multiplyScalar(1 / Math.PI)
  }
}

/** Matches what the standard materials do with the lights above. */
export const LIGHTING = /* glsl */ `
uniform vec3 uToStar, uStar, uToPlanet, uShine, uFill;
vec3 lightOn(vec3 n) {
  return uStar * max(dot(n, uToStar), 0.0) + uShine * (dot(n, uToPlanet) * 0.5 + 0.5) + uFill;
}
`
