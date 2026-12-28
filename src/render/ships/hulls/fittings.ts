import { type BufferGeometry, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import type { Hardpoint } from '../../../sim/config.ts'
import { Assembly, type Fitting } from '../kit/assembly.ts'
import { windowsOn } from '../kit/cladding.ts'
import type { Plated } from '../kit/hull.ts'
import { beam, block, hoop, pipe, turned } from '../kit/parts.ts'
import type { Dice } from '../kit/dice.ts'
import { plating, type Plating, SWATCH, type Swatch } from '../kit/plating.ts'
import { TONE } from '../kit/tones.ts'

/**
 * What a hull is made of: painted armor, painted decks with windows, machinery, bare metal,
 * lamps and glass. Each layer is one material and therefore one draw.
 */
export type HullLayer = 'paint' | 'decks' | 'works' | 'metal' | 'glow' | 'glass'
export type HullBox = Assembly<HullLayer>

/** A round hole in the stern, or the flame that comes out of one. */
export interface Nozzle {
  position: Vector3
  radius: number
}

export interface HullModel {
  ship: HullBox
  /** Flames of the nozzles that belong to the hull. */
  nozzles: Nozzle[]
  /** Where the engines of the workshop go. */
  seats: Nozzle[]
}

export const createModel = (): HullModel => ({ ship: new Assembly<HullLayer>(), nozzles: [], seats: [] })

/** Lamps: ours are cool, cabins are warm. */
export const LAMP = { drive: '#8fd0ff', cabin: '#ffcf96', port: '#ff4a3a', starboard: '#4dff9e', force: '#5fb4ff' } as const

export type Tones = (place: { u: number; across: number; area: number; dice: Dice }) => Swatch | null

/** Two colors mixed at random, with a few holes that show what is behind the armor. */
export const mostly = (first: Swatch, second: Swatch, share: number, holes = 0): Tones => ({ dice }) => {
  const roll = dice()
  if (roll < holes) return null
  return roll < holes + share ? second : first
}

/** Signal color on everything before a certain place. */
export const tipped = (before: number, tones: Tones): Tones => (place) => (place.u < before ? 'accent' : tones(place))

/** Armor on several sides of a hull at once. */
export function coat(ship: HullBox, hull: Plated, along: readonly [number, number], sides: readonly number[], plan: Omit<Plating, 'side' | 'along'>): void {
  sides.forEach((side, i) => plating(ship, hull, { ...plan, side, along, seed: plan.seed + i * 17 }))
}

export const at = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z)

/** Turns parts built to look up along Y and forward along -Z, and puts them somewhere on a ship. */
export function planted(up: Vector3, place: Vector3, forward = new Vector3(0, 0, -1)): Matrix4 {
  const back = forward.clone().negate().addScaledVector(up, forward.dot(up)).normalize()
  return new Matrix4().makeBasis(new Vector3().crossVectors(up, back), up, back).setPosition(place)
}

const moved = (parts: BufferGeometry[], place: Matrix4): BufferGeometry[] => parts.map((part) => part.applyMatrix4(place))

/** How far above its foot a turret carries the barrels, as a share of its width. */
export const BEARING = 0.34

export interface TurretPlace {
  /** The middle of the foot, looking up along Y and forward along -Z. */
  place: Matrix4
  size: number
}

/** Turrets stand exactly where the rules let the shots out. */
export const turretPlaces = (hardpoints: readonly Hardpoint[]): TurretPlace[] =>
  hardpoints.flatMap(({ position, up, size }) => {
    if (!up) return []
    const dome = at(up.x, up.y, up.z).normalize()
    return [{ place: planted(dome, at(position.x, position.y, position.z).addScaledVector(dome, -BEARING * size)), size }]
  })

/** The foot of a turret stays with the hull, the rest turns. `size` is its width in meters. */
export function turretFoot(ship: HullBox, place: Matrix4, size: number, fitting: Fitting = {}): void {
  const s = size
  ship.add('works', moved([turned([[-0.16 * s, 0.7 * s], [-0.02 * s, 0.7 * s], [0.04 * s, 0.62 * s], [0.04 * s, 0.3 * s]], 20).rotateX(-Math.PI / 2)], place), { ...fitting, color: TONE.gunmetal })
}

/** The armored head of a turret, one meter wide. It stands on the middle of its foot and turns with the guns. */
export function buildTurretHead(head: HullBox): void {
  head.add('metal', turned([[0.02, 0.56], [0.12, 0.56], [0.14, 0.4]], 20).rotateX(-Math.PI / 2), { color: TONE.graphite })
  head.add('paint', [-1, 1].map((side) => block(0.2, 0.4, 1.02, 0.05, 0.82).translate(side * 0.36, 0.33, 0.06)), { swatch: SWATCH.main })
  head.add('paint', block(0.6, 0.13, 0.7, 0.03, 0.86).translate(0, 0.53, 0.2), { swatch: SWATCH.second })
  head.add('works', block(0.5, 0.3, 0.62, 0.04).translate(0, 0.32, 0.26), { color: TONE.gunmetal })
  head.add('glow', block(0.12, 0.03, 0.03, 0.005).translate(0.16, 0.6, -0.12), { color: LAMP.drive })
}

/** A socket in the stern for an engine of the workshop, which fills a circle of this radius. */
export function addSeat({ ship, seats }: HullModel, position: Vector3, radius: number, { sides = 14, mirrored = false }: { sides?: number; mirrored?: boolean } = {}): void {
  const place = (part: BufferGeometry) => part.scale(radius, radius, radius).translate(position.x, position.y, position.z)
  ship.add('metal', place(turned([[-0.7, 0.86], [-0.55, 1.12], [0.02, 1.16], [0.06, 1.08], [-0.1, 1], [-0.42, 0.94], [-0.44, 0.1]], sides * 2)), { mirrored, color: TONE.gunmetal })
  ship.add('metal', place(hoop([[-0.06, 1.14], [-0.03, 1.24], [0.1, 1.24], [0.13, 1.1]], sides * 2)), { mirrored, color: TONE.titanium })
  ship.add('works', place(hoop([[-0.9, 1.16], [-0.8, 1.32], [-0.2, 1.32], [-0.12, 1.16]], sides)), { mirrored, color: TONE.steel })
  seats.push({ position: position.clone(), radius })
  if (mirrored) seats.push({ position: at(-position.x, position.y, position.z), radius })
}

const petal = (angle: number): BufferGeometry => block(0.26, 0.07, 0.78, 0.02, 0.72).translate(0, 1.0, 0.42).applyMatrix4(new Matrix4().makeRotationZ(angle))

/** A nozzle that is part of its hull: a cowl of petals around a throat full of light, looking back along +Z. */
export function addNozzle({ ship, nozzles }: HullModel, position: Vector3, radius: number, { sides = 14, cowl = true, mirrored = false }: { sides?: number; cowl?: boolean; mirrored?: boolean } = {}): void {
  const r = radius
  const place = (parts: BufferGeometry[]) => parts.map((part) => part.scale(r, r, r).translate(position.x, position.y, position.z))
  const fitting = { mirrored }
  ship.add('metal', place([turned([[-0.7, 0.86], [-0.55, 1.1], [0.06, 1.12], [0.1, 1.05], [0.62, 0.93], [0.64, 0.87], [0.05, 0.86], [-0.35, 0.62], [-0.36, 0.1]], sides * 2)]), { ...fitting, color: TONE.gunmetal })
  ship.add('metal', place([hoop([[0.0, 1.12], [0.03, 1.2], [0.17, 1.2], [0.2, 1.08]], sides * 2)]), { ...fitting, color: TONE.titanium })
  ship.add('metal', place(Array.from({ length: sides }, (_, i) => petal(((i + 0.5) / sides) * Math.PI * 2))), { ...fitting, color: TONE.graphite })
  if (cowl) ship.add('works', place([hoop([[-0.9, 1.16], [-0.8, 1.3], [-0.14, 1.3], [-0.06, 1.16]], sides)]), { ...fitting, color: TONE.steel })
  ship.add('glow', place([turned([[-0.34, 0.05], [-0.32, 0.6], [0.02, 0.82], [0.03, 0.8], [-0.24, 0.52], [-0.25, 0.05]], sides * 2)]), { ...fitting, color: LAMP.drive })
  nozzles.push({ position: position.clone().add(at(0, 0, radius * 0.3)), radius: radius * 0.86 })
  if (mirrored) nozzles.push({ position: at(-position.x, position.y, position.z + radius * 0.3), radius: radius * 0.86 })
}

/** A lattice mast with crossbars, thinner towards its tip. */
export function addMast(ship: HullBox, foot: Vector3, height: number, { bars = 3, width = 0.05, fitting = {} }: { bars?: number; width?: number; fitting?: Fitting } = {}): void {
  const tip = foot.clone().add(at(0, height, 0))
  ship.add('metal', pipe([foot, foot.clone().lerp(tip, 0.55)], width, 6), { ...fitting, color: TONE.steel })
  ship.add('metal', pipe([foot.clone().lerp(tip, 0.5), tip], width * 0.45, 5), { ...fitting, color: TONE.steel })
  for (let i = 0; i < bars; i++) {
    const middle = foot.clone().lerp(tip, 0.45 + (i / bars) * 0.42)
    const reach = height * 0.13 * (1 - i * 0.22)
    ship.add('metal', beam(middle.clone().add(at(-reach, 0, 0)), middle.clone().add(at(reach, 0, 0)), width * 0.6, width * 0.6), { ...fitting, color: TONE.steel })
  }
  ship.add('glow', block(width * 1.4, width * 1.4, width * 1.4, 0.004).translate(tip.x, tip.y, tip.z), { ...fitting, color: LAMP.port })
}

/** A row of lit windows along one side of a hull. Every now and then somebody sleeps. */
export function addWindows(ship: HullBox, hull: Plated, { side, across, along, step, size, lift = 0.02, asleep = 0.25, color = LAMP.cabin, fitting = {} }: {
  side: number
  across: number
  along: readonly [number, number]
  step: number
  size: readonly [number, number]
  lift?: number
  asleep?: number
  color?: string
  fitting?: Fitting
}): void {
  const count = Math.max(1, Math.round(Math.abs(along[1] - along[0]) / step))
  const spots = Array.from({ length: count }, (_, i) => i)
    .filter((i) => Math.abs(Math.sin(i * 12.9898 + side * 4.1) * 43758.5453) % 1 > asleep)
    .map((i) => hull.spot(MathUtils.lerp(...along, (i + 0.5) / count), side, across))
  ship.add('glow', windowsOn(hull.skin.raised(() => lift), spots, [size[0], size[1], 0.05]), { ...fitting, color })
}

/** A thin line of light along a side of a hull. */
export function addStrip(ship: HullBox, hull: Plated, { side, across, along, width = 0.05, lift = 0.02, color = LAMP.drive, fitting = {} }: {
  side: number
  across: number
  along: readonly [number, number]
  width?: number
  lift?: number
  color?: string
  fitting?: Fitting
}): void {
  const skin = hull.skin.raised(() => lift)
  const steps = 8
  for (let i = 0; i < steps; i++) {
    const [from, to] = [i, i + 1].map((k) => skin.at(...hull.spot(MathUtils.lerp(...along, k / steps), side, across)))
    ship.add('glow', beam(from, to, width, width), { ...fitting, color })
  }
}

/** A dish on a short arm, looking along `towards`. */
export function addDish(ship: HullBox, foot: Vector3, radius: number, towards: Vector3, fitting: Fitting = {}): void {
  const turn = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(at(0, 0, 1), towards.clone().normalize())).setPosition(foot.clone().add(at(0, radius * 0.9, 0)))
  const r = radius
  ship.add('metal', turned([[-0.12 * r, 0.1 * r], [-0.06 * r, 0.4 * r], [0.22 * r, r], [0.27 * r, r], [0.02 * r, 0.42 * r], [-0.02 * r, 0.06 * r]], 20).applyMatrix4(turn), { ...fitting, color: '#c4c8c6' })
  ship.add('metal', turned([[0, 0.05 * r], [0.5 * r, 0.03 * r], [0.52 * r, 0.09 * r], [0.6 * r, 0.09 * r]], 8).applyMatrix4(turn), { ...fitting, color: TONE.graphite })
  ship.add('metal', pipe([foot, foot.clone().add(at(0, radius * 0.9, 0))], radius * 0.1, 6), { ...fitting, color: TONE.gunmetal })
}
