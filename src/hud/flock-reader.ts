import { type Speaker, VILMA } from '../content/cast.ts'
import { FLOCK, PATROL, skipperOf, traderName } from '../content/flock.ts'
import { HUB_TEXTS } from '../content/hub.ts'
import { PLACE_TEXTS } from '../content/galaxy.ts'
import { formatDistance, SHIP_NAMES } from '../content/strings.ts'
import { canDock, DOCK_SPOT, HUB, isAtHub } from '../sim/hub.ts'
import { type Buyer, buyerFor, marketAt, stationOf } from '../sim/market.ts'
import { distance, type Vec3 } from '../sim/math.ts'
import { isPresent, specOf } from '../sim/ships.ts'
import { salesOf, valueOf } from '../sim/shop.ts'
import { areHostile } from '../sim/sides.ts'
import type { PilotState, ShipState, TraderKind, World } from '../sim/types.ts'
import type { FriendMark, Mark, OfferInfo, ScreenPoint } from './frame.ts'

/** Further away a friendly ship is just another light in the sky. */
const FRIEND_RANGE = 2600
/** Our own warships are everywhere in a battle, so only the closest ones get a mark. */
const WARSHIP_RANGE = 1900
/** From here on one can read its name. */
const NAME_RANGE = 900
/** Ships count from one, so this number is free for the station. */
const STATION_ID = 0
/** Meters from the middle of a station to its top. */
const STATION_HEIGHT = 190
const DOCK_HEIGHT = 210

/** The name of a trader, null for everybody who is not on an errand. */
export function nameOf(world: World, shipId: number): string | null {
  const errand = world.errands[shipId]
  const ship = errand && world.ships.find(({ id }) => id === shipId)
  return ship ? traderName(ship.kind as TraderKind, errand.callsign) : null
}

/** Whoever sits in a ship of the Flock. */
export function crewOf(world: World, shipId: number): Speaker {
  const name = nameOf(world, shipId)
  const ship = world.ships.find(({ id }) => id === shipId)
  return name && ship ? skipperOf(name, SHIP_NAMES[ship.kind]) : PATROL
}

/** Where something is on the screen and how much of it it covers. */
export type Outline = Mark & { extent: ScreenPoint }
type Locate = (ship: ShipState) => Outline

/** Everybody of the Flock who is worth a mark. Whoever calls for help gets one across the whole place. */
export function readFriends(world: World, me: ShipState, locate: Locate): FriendMark[] {
  return world.ships
    .filter((ship) => isPresent(ship) && !areHostile(me, ship) && ship.id !== me.id && !ship.mount)
    .filter((ship) => ship.team === 'flock' || ship.team === 'navy')
    .filter((ship) => isInDistress(world, ship) || distance(ship.position, me.position) < (isWarship(ship) ? WARSHIP_RANGE : FRIEND_RANGE))
    .map((ship) => markFriend(world, me, ship, locate))
}

/** A station out of reach gets a mark as well, as long as the pilot has something to sell and nobody closer would buy it. */
export function readStation(world: World, me: ShipState, pilot: PilotState, locate: (position: Vec3, radius: number) => Outline): FriendMark[] {
  if (isAtHub(world) && !me.jump && !canDock(world, me)) return [markHarbor(HUB_TEXTS.dockName, formatDistance(distance(DOCK_SPOT, me.position)), locate(DOCK_SPOT, DOCK_HEIGHT))]
  const station = stationOf(world.place)
  if (!station || !marketAt(world, world.place) || me.jump || me.wanted > 0) return []
  if (salesOf(pilot).length === 0 || buyerFor(world, me)) return []
  return [markHarbor(PLACE_TEXTS[world.place].name, FLOCK.buysCargo(formatDistance(distance(station.position, me.position))), locate(station.position, STATION_HEIGHT))]
}

const markHarbor = (name: string, detail: string, outline: Outline): FriendMark => ({ ...outline, id: STATION_ID, name, detail, isWarship: false, isNear: true, inDistress: false, health: 1 })

const isWarship = ({ team }: ShipState): boolean => team === 'navy'

const isInDistress = (world: World, { id }: ShipState): boolean => Boolean(world.errands[id]?.alarm)

/** Wingmen follow their leader in the same way, but only traders are on an errand. */
const isEscort = (world: World, { id }: ShipState): boolean => Boolean(world.errands[world.brains[id]?.wardId ?? 0])

function markFriend(world: World, me: ShipState, ship: ShipState, locate: Locate): FriendMark {
  const spec = specOf(ship)
  const away = distance(ship.position, me.position)
  const inDistress = isInDistress(world, ship)
  return {
    ...locate(ship),
    id: ship.id,
    isWarship: isWarship(ship),
    name: isWarship(ship) ? SHIP_NAMES[ship.kind] : (nameOf(world, ship.id) ?? (isEscort(world, ship) ? FLOCK.escort : FLOCK.patrol)),
    detail: inDistress ? FLOCK.underAttack(formatDistance(away)) : describe(world, ship),
    isNear: away < NAME_RANGE,
    inDistress,
    health: (ship.shield + ship.hull) / (spec.shield + spec.hull),
  }
}

function describe(world: World, { id, kind }: ShipState): string {
  const errand = world.errands[id]
  return errand ? FLOCK.load(SHIP_NAMES[kind], errand.cargo) : SHIP_NAMES[kind]
}

/** Where the pilot could dock or sell right now, null when nobody is around or the hold has nothing to spare. */
export function readOffer(world: World, me: ShipState, pilot: PilotState): OfferInfo | null {
  if (canDock(world, me)) return { buyer: PLACE_TEXTS[HUB].name, detail: HUB_TEXTS.dockDetail, lines: [], action: HUB_TEXTS.dock, sum: null }
  const sales = salesOf(pilot)
  const buyer = sales.length > 0 ? buyerFor(world, me) : null
  if (!buyer) return null
  const { prices, shortage } = buyer
  return {
    buyer: buyerName(world, buyer),
    detail: shortage ? FLOCK.shortOf(shortage) : FLOCK.onTheWay,
    lines: sales.map(({ item, amount }) => ({ ore: item, amount, price: prices[item], isShort: item === shortage })),
    action: FLOCK.sell,
    sum: valueOf(sales, prices),
  }
}

const buyerName = (world: World, { id }: Pick<Buyer, 'id'>): string => (id === null ? null : nameOf(world, id)) ?? PLACE_TEXTS[world.place].name

/** Whoever thanks for the cargo. Every station has somebody like Vilma, and in most of them it is her. */
export const buyerOf = (world: World, id: number | null): Speaker => (id === null ? { ...VILMA, role: PLACE_TEXTS[world.place].name } : crewOf(world, id))
