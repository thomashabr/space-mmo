import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { DOCK, SPINE, TIERS } from '../../../sim/landmarks/city.ts'
import { createDice } from '../../ships/kit/dice.ts'

// Where every tower of the city stands. The same city every time.

export interface Lot {
  /** Which of the shapes in walls.ts. */
  shape: number
  at: Matrix4
}

export interface CityPlan {
  towers: Lot[]
  houses: Matrix4[]
  /** Tips with a lamp that warns ships. */
  tips: Vector3[]
}

const UP = new Vector3(0, 1, 0)
const DOWN = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI)
const SHAPES = 5

const spot = (angle: number, radius: number, height: number): Vector3 => new Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius)

/** `density` 1 is the whole city, phones get by with less. */
export function drawPlan(density: number): CityPlan {
  const dice = createDice(4711)
  const plan: CityPlan = { towers: [], houses: [], tips: [] }

  const raise = (at: Vector3, width: number, length: number, angle: number, hangs: boolean): void => {
    const turn = new Quaternion().setFromAxisAngle(UP, -angle)
    if (hangs) turn.multiply(DOWN)
    plan.towers.push({ shape: Math.floor(dice() * SHAPES), at: new Matrix4().compose(at, turn, new Vector3(width, length, width * (0.75 + dice() * 0.5))) })
    if (length > 420 && dice() < 0.6) plan.tips.push(at.clone().add(new Vector3(0, hangs ? -length : length, 0)))
  }

  TIERS.forEach(({ radius, height, width, thickness }, tier) => {
    const around = Math.PI * 2 * radius
    const rows = Math.round(width / 95)
    const count = Math.round((around / 105) * density)
    // The city is deepest where the tiers have their festoons, like the drops of glass on a chandelier.
    const depth = [420, 760, 900, 980][tier]
    for (let row = 0; row < rows; row++) {
      const reach = radius + ((row + 0.5) / rows - 0.5) * width * 0.86
      for (let i = 0; i < count; i++) {
        const angle = ((i + (row % 2) / 2 + dice() * 0.4) / count) * Math.PI * 2
        const festoon = Math.abs(Math.cos(angle * 6)) ** 1.6
        const size = 46 + dice() * 44
        raise(spot(angle, reach, height - thickness * 0.5 + 6), size, depth * (0.2 + festoon * 0.62) * (0.55 + dice() * 0.6), angle, true)
        // Candles stand on the widest tier and on the crown.
        if (tier < 2 && dice() < 0.62) raise(spot(angle + 0.004, reach, height + thickness * 0.5 - 6), size * 0.92, (110 + dice() ** 3 * 620) * (0.6 + festoon * 0.8), angle, false)
      }
    }
    const homes = Math.round((around / 34) * density)
    for (let i = 0; i < homes; i++) {
      const angle = dice() * Math.PI * 2
      const at = spot(angle, radius + (dice() - 0.5) * width * 0.92, height + thickness * 0.5 - 2)
      const size = 16 + dice() * 26
      plan.houses.push(new Matrix4().compose(at, new Quaternion().setFromAxisAngle(UP, -angle), new Vector3(size, 14 + dice() ** 2 * 60, size * (0.7 + dice()))))
    }
  })

  // The spine is a bundle of the tallest towers of all.
  const bundle = Math.round(150 * density)
  for (let i = 0; i < bundle; i++) {
    const angle = i * 2.39996
    const share = i / bundle
    const reach = 70 + Math.sqrt(share) * 560
    const near = 1 - share
    raise(spot(angle, reach, -900), 80 + dice() * 70, 500 + near ** 1.7 * (-SPINE.bottom - 1750) * (0.75 + dice() * 0.3), angle, true)
    if (share > 0.12) raise(spot(angle, reach * 0.8, 1560), 70 + dice() * 60, 200 + near ** 2 * (SPINE.top - 1900) * (0.7 + dice() * 0.4), angle, false)
  }

  // Small houses along both sides of the jetty
  const stops = Math.round(46 * density)
  for (let i = 0; i < stops; i++) {
    for (const side of [-1, 1]) {
      const z = MathUtils.lerp(DOCK.from, DOCK.to + 420, (i + dice() * 0.6) / stops)
      const size = 26 + dice() * 26
      const hangs = dice() < 0.6
      raise(new Vector3(side * (150 + dice() * 22), DOCK.height + (hangs ? -14 : 14), z), size, 60 + dice() ** 2 * 240, 0, hangs)
    }
  }
  return plan
}
