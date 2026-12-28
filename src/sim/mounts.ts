import { add, angleBetween, FORWARD, lookRotation, rotate, slerp, type Vec3 } from './math.ts'
import { specOf } from './ships.ts'
import type { ShipState, World } from './types.ts'

// Guns, generators and hearts are ships bolted to a giant. So are the burning eyes and
// the furnace of the boss.

export const partsOf = (world: World, giantId: number): ShipState[] => world.ships.filter((ship) => ship.mount?.giantId === giantId)

type Part = Pick<ShipState, 'kind'>

/** Whatever this is bolted to dies with it. */
export const isHeart = ({ kind }: Part): boolean => kind === 'heart' || kind === 'reactor'
/** Keeps shots away from a heart. */
export const isCover = ({ kind }: Part): boolean => kind === 'generator' || kind === 'projector'
/** These aim by themselves, everything else is welded on. */
export const isGun = ({ kind }: Part): boolean => kind === 'turret' || kind === 'feather' || kind === 'battery'

const isCovered = (world: World, { mount }: ShipState): boolean =>
  world.ships.some((other) => isCover(other) && other.alive && other.mount?.giantId === mount?.giantId)

/** The shield around a whole flagship only breaks when its fleet is losing. */
const isShielded = ({ war }: World, { faction }: ShipState): boolean => war?.stage !== 'breach' || faction === war.side

/** Nothing can hurt a heart as long as something covers it, a flagship behind its shield, or a part of the boss before its time has come. */
export function isSealed(world: World, ship: ShipState): boolean {
  switch (ship.kind) {
    case 'heart':
      return isCovered(world, ship)
    case 'battery':
    case 'projector':
      return isShielded(world, ship)
    case 'reactor':
      return isShielded(world, ship) || isCovered(world, ship)
    case 'feather':
      return world.raid?.stage !== 'feathers'
    case 'furnace':
      return world.raid?.stage !== 'heart'
    default:
      return false
  }
}

/** Mounted parts go wherever the body goes. */
export function carryPart(world: World, part: ShipState): void {
  const { mount } = part
  const body = world.raid?.id === mount?.giantId ? world.raid : world.giants.find(({ id }) => id === mount?.giantId)
  if (!body || !mount) return
  part.position = add(body.position, rotate(body.orientation, mount.offset))
  part.velocity = body.velocity
  if (!isGun(part)) part.orientation = body.orientation
}

/** Turns a gun towards a direction as fast as it can and tells how far away from it the barrel still points. */
export function turnGun(gun: ShipState, aim: Vec3, up: Vec3, dt: number): number {
  const wanted = lookRotation(aim, up)
  const away = angleBetween(rotate(gun.orientation, FORWARD), aim)
  gun.orientation = away < 1e-3 ? wanted : slerp(gun.orientation, wanted, Math.min(1, (specOf(gun).yawRate * dt) / away))
  return away
}
