import { type LandmarkSpec, PLACE_IDS, PLACES } from './atlas.ts'
import { ORE_PRICES, TRADE } from './config.ts'
import { distance, type Vec3 } from './math.ts'
import { isPresent } from './ships.ts'
import { ORES, salesOf, sellCargo } from './shop.ts'
import type { Ore, PlaceId, Prices, ShipState, World, WorldEvent } from './types.ts'

// Who buys ore out there and for how much. Stations pay best, traders on their way
// are closer.

/** Somebody close enough to sell to. */
export interface Buyer {
  /** Null for a station. */
  id: number | null
  position: Vec3
  prices: Prices
  /** What the station pays extra for, null for a trader. */
  shortage: Ore | null
}

const MARKETS: readonly PlaceId[] = PLACE_IDS.filter((place) => PLACES[place].market)

export const stationOf = (place: PlaceId): LandmarkSpec | undefined => PLACES[place].landmarks.find(({ kind }) => kind === 'station')

/** What a station pays for a piece and what it has run short of. */
export interface Market {
  prices: Prices
  shortage: Ore
}

/** Shortages change from time to time, and never two stations need the same. Null for places that buy nothing. */
export function marketAt(world: World, place: PlaceId): Market | null {
  const { market } = PLACES[place]
  if (!market) return null
  const shortage = ORES[(Math.floor(world.time / TRADE.shortageSeconds) * 3 + world.season + MARKETS.indexOf(place)) % ORES.length]
  return { prices: { ...market, [shortage]: Math.round(market[shortage] * TRADE.shortageRate) }, shortage }
}

const TRADER_PRICES = Object.fromEntries(ORES.map((ore) => [ore, Math.round(ORE_PRICES[ore] * TRADE.traderRate)])) as Record<Ore, number>

/** The best buyer within reach. Nobody trades with somebody the Flock is after. */
export function buyerFor(world: World, ship: ShipState): Buyer | null {
  if (!isPresent(ship) || ship.jump || ship.wanted > 0) return null
  const station = stationOf(world.place)
  const market = marketAt(world, world.place)
  if (station && market && distance(ship.position, station.position) < TRADE.stationRange) return { id: null, position: station.position, ...market }
  const traders = world.ships
    .filter((other) => world.errands[other.id] && !world.errands[other.id].alarm && isPresent(other) && distance(other.position, ship.position) < TRADE.traderRange)
    .toSorted((a, b) => distance(a.position, ship.position) - distance(b.position, ship.position))
  return traders.length > 0 ? { id: traders[0].id, position: traders[0].position, prices: TRADER_PRICES, shortage: null } : null
}

/** Sells everything the pilot can spare to whoever is around. */
export function trade(world: World, ship: ShipState, events: WorldEvent[]): void {
  const pilot = world.pilots[ship.id]
  const buyer = buyerFor(world, ship)
  if (!pilot || !buyer) return
  const sales = salesOf(pilot)
  if (sales.length === 0) return
  const money = sellCargo(pilot, buyer.prices)
  events.push({ type: 'cargoSold', shipId: ship.id, buyerId: buyer.id, sales, money, position: ship.position, to: buyer.position })
}
