// Plays the story the way a patient person would. The tests use it to prove that
// the game can be finished, and it can fly the real game when something has to be watched.

import { findLandmark } from '../src/sim/atlas.ts'
import { CAGE, DASH, NOVA } from '../src/sim/config.ts'
import { piecesLeft } from '../src/sim/fields.ts'
import { avoidSolids } from '../src/sim/fighters.ts'
import { idleInput } from '../src/sim/flight.ts'
import { add, addScaled, cross, distance, dot, normalize, scale, sub, UP, vec3 } from '../src/sim/math.ts'
import { isGun, isHeart, isSealed } from '../src/sim/mounts.ts'
import { isRelic } from '../src/sim/pilot.ts'
import { questOf } from '../src/sim/quests.ts'
import { hasBody, heartOf } from '../src/sim/raid.ts'
import { nearestShade } from '../src/sim/raid-attacks.ts'
import { nextStop } from '../src/sim/routes.ts'
import { isPresent, specOf } from '../src/sim/ships.ts'
import { areHostile } from '../src/sim/sides.ts'
import { solidsOf } from '../src/sim/solids.ts'
import { leadPoint } from '../src/sim/targeting.ts'
import { STEP_SECONDS } from '../src/sim/world.ts'
import { createLook } from './look.mjs'

const nearest = (list, from, positionOf = (item) => item.position) =>
  list.toSorted((a, b) => distance(positionOf(a), from) - distance(positionOf(b), from))[0]

/** Across a line that passes close by, away from it. */
const asideOf = (ship, origin, course) => {
  const offset = sub(ship.position, origin)
  const across = addScaled(offset, course, -dot(offset, course))
  return normalize(add(across, scale(normalize(cross(course, UP)), 5)))
}

/** Changes sides every few seconds, so that it is hard to hit. */
const sway = (world, seconds, amount) => (Math.sin((world.time / seconds) * Math.PI) > 0 ? amount : -amount)

export function createAutopilot() {
  const look = createLook()
  let run = { partId: null, away: null, timer: 0 }

  const flyTo = (world, ship, point, throttle = 1) => ({
    ...look.along(ship, avoidSolids(solidsOf(world), ship, specOf(ship), sub(point, ship.position))),
    throttle,
  })

  const shootAt = (ship, enemy) => {
    const { gun } = specOf(ship)
    const lead = leadPoint(ship, enemy, gun.speed)
    const input = look.at(ship, lead)
    const onTarget = look.isOn(ship, lead) && distance(enemy.position, ship.position) < Math.min(1000, gun.speed * gun.life)
    return { ...input, fire: onTarget, missile: onTarget && ship.lock === 1, aimAssist: 0.05 }
  }

  const mine = (world, ship, item) => {
    const drop = nearest(world.drops.filter((other) => other.item === item), ship.position)
    const range = drop ? distance(drop.position, ship.position) : Infinity
    if (range < 900 || (drop && isRelic(item))) return flyTo(world, ship, drop.position, range > 1200 ? 1 : 0.5)
    const rock = nearest(world.rocks.filter((other) => other.ore === item && piecesLeft(world, other) > 0), ship.position)
    // Nothing worth mining around, so fly on. The field never ends.
    if (!rock) return flyTo(world, ship, addScaled(ship.position, vec3(0.6, 0, -0.8), 2000))
    if (distance(rock.position, ship.position) - rock.radius > 420) return flyTo(world, ship, rock.position)
    return { ...look.at(ship, rock.position), fire: ship.depositId === rock.id }
  }

  /** Fights the way people do with a mouse: eyes on the enemy, never too close and never in the same place. */
  const duel = (world, ship, enemy) => {
    const { gun } = specOf(ship)
    const range = distance(enemy.position, ship.position)
    const best = Math.min(450, gun.speed * gun.life * 0.6)
    const input = shootAt(ship, enemy)
    if (range > best + 700) return { ...input, throttle: 1, boost: ship.energy > 60 }
    return { ...input, throttle: range > best + 150 ? 1 : range < best - 200 ? -1 : 0, strafe: sway(world, 2.3, 1), lift: sway(world, 3.7, 0.7) }
  }

  /** What has to be avoided right now has its own answer, null when it is time to shoot. */
  const dodge = (world, ship) => {
    const { raid } = world
    const { attack, position } = raid
    if (attack?.type === 'nova' && attack.age < NOVA.chargeSeconds + 0.2) {
      const shade = nearestShade(raid, ship.position)
      if (!shade) return null
      const range = distance(shade, ship.position)
      if (range < 60) return idleInput()
      const course = range > 200 ? avoidSolids(solidsOf(world), ship, specOf(ship), sub(shade, ship.position)) : sub(shade, ship.position)
      return { ...look.along(ship, course), throttle: range > 200 ? 1 : 0.4, boost: range > 420 }
    }
    if (attack?.type === 'cage' && attack.age > CAGE.aimSeconds - 0.5 && attack.age < CAGE.aimSeconds + CAGE.closeSeconds) {
      return { ...flyTo(world, ship, addScaled(ship.position, asideOf(ship, heartOf(raid), attack.course), 900)), boost: true }
    }
    const phoenix = world.ships.find(({ id }) => id === raid.phoenixId)
    if (attack?.type === 'dash' && phoenix && attack.stunnedAt === null && attack.age > DASH.aimSeconds - 0.6 && attack.age < DASH.aimSeconds + DASH.flySeconds) {
      return { ...flyTo(world, ship, addScaled(ship.position, asideOf(ship, phoenix.position, attack.course), 900)), boost: true }
    }
    // The middle of a ring is safe and even charges the shield.
    const ring = raid.rings.find((other) => !other.spent && distance(other.position, ship.position) < 850 && dot(sub(ship.position, other.position), other.velocity) > 0)
    if (ring) return { ...look.along(ship, sub(ring.position, ship.position)), throttle: 0.6 }
    if (hasBody(raid.stage) && distance(ship.position, position) < 380) return { ...flyTo(world, ship, addScaled(ship.position, sub(ship.position, position), 4)), boost: true }
    return null
  }

  /** Attack runs against the parts of a giant: generators first, then the open heart. */
  const attackGiant = (world, ship, giant) => {
    const parts = world.ships.filter((other) => other.mount?.giantId === giant.id && other.alive && !isSealed(world, other))
    const aims = parts.filter((part) => !isGun(part))
    const part = aims.find((other) => other.id === run.partId) ?? nearest(aims, ship.position)
    if (!part || giant.phase === 'dying') return { ...flyTo(world, ship, addScaled(giant.position, UP, 900)), boost: true }
    run.partId = part.id
    run.timer += STEP_SECONDS
    if (run.away) {
      if (run.timer > 4.5) run = { partId: part.id, away: null, timer: 0 }
      else return { ...flyTo(world, ship, add(ship.position, run.away)), boost: run.timer < 1.5 }
    }
    // The heart of a pirate hangs under the spine, everything else stands on top of the hull.
    const side = isHeart(part) && !giant.faction ? -1 : 1
    const range = distance(part.position, ship.position)
    if (range < 190 || run.timer > 14) {
      run.away = normalize(add(scale(cross(normalize(sub(part.position, ship.position)), UP), 700), vec3(0, side * 420, 0)))
      run.timer = 0
    }
    if (range > 900) return flyTo(world, ship, addScaled(part.position, UP, side * (range - 700) * 0.5))
    return { ...shootAt(ship, part), throttle: 0.5, strafe: sway(world, 2.3, 0.8) }
  }

  /** Shoots whatever is open, from in front of the bird and at a distance that leaves time to react. */
  const attackBird = (world, ship) => {
    const { raid } = world
    const avoid = dodge(world, ship)
    if (avoid) return avoid
    if (raid.egg) return flyTo(world, ship, raid.egg.position, 0.5)
    const targets = world.ships.filter((other) => other.mount?.giantId === raid.id && other.alive && !isSealed(world, other))
    const part = targets.find((other) => other.id === run.partId) ?? nearest(targets, ship.position)
    if (!part) return distance(raid.position, ship.position) > 1300 ? flyTo(world, ship, raid.position) : look.along(ship, sub(raid.position, ship.position))
    run.partId = part.id
    const { gun } = specOf(ship)
    const range = distance(part.position, ship.position)
    const best = Math.min(620, gun.speed * gun.life * 0.6)
    return { ...shootAt(ship, part), throttle: range > best + 150 ? 1 : range < best - 150 ? -1 : 0, strafe: sway(world, 2.9, 0.8) }
  }

  return function fly(world, id) {
    const ship = world.ships.find((other) => other.id === id)
    const pilot = world.pilots[id]
    if (!ship || !isPresent(ship) || ship.jump) return idleInput()
    const { raid } = world
    if (raid?.stage === 'phoenix') {
      const avoid = dodge(world, ship)
      if (avoid) return avoid
      if (distance(raid.position, ship.position) > 1800) return flyTo(world, ship, raid.position)
    } else if (raid && (raid.stage !== 'won' || raid.egg)) return attackBird(world, ship)
    const enemies = world.ships.filter((other) => areHostile(ship, other) && isPresent(other) && world.brains[other.id])
    const flagship = world.war?.stage === 'breach' && world.giants.find(({ faction, phase }) => faction !== world.war.side && phase === 'fight')
    if (flagship) return attackGiant(world, ship, flagship)
    const hunters = enemies.filter((other) => world.war || (world.brains[other.id].mode !== 'patrol' && distance(other.position, ship.position) < 2200))
    if (hunters.length > 0) return duel(world, ship, hunters.find((other) => other.id === ship.targetId) ?? nearest(hunters, ship.position))
    const goal = questOf(pilot)?.goal
    if (!goal) return idleInput()
    if (goal.place !== world.place) return { ...idleInput(), jumpTo: nextStop(world.place, goal.place) }
    const giant = world.giants[0]
    if (giant && (goal.type === 'giant' || goal.item === 'spark')) return attackGiant(world, ship, giant)
    if (goal.type === 'reach') return flyTo(world, ship, findLandmark(goal.place, goal.landmark).position)
    if (goal.type === 'relight') return flyTo(world, ship, addScaled(findLandmark(goal.place, 'gate').position, vec3(0, 0, 1), 900), 0.5)
    if (goal.type === 'hunt') {
      const prey = nearest(enemies, ship.position)
      return prey ? flyTo(world, ship, prey.position) : idleInput()
    }
    return mine(world, ship, goal.item)
  }
}
