import type { BufferGeometry } from 'three'
import { SHIPS } from '../../../sim/config.ts'
import type { Faction, MountedKind } from '../../../sim/types.ts'
import { at, type HullBox, type HullLayer, LAMP } from '../hulls/fittings.ts'
import { Assembly } from '../kit/assembly.ts'
import { evenly } from '../kit/cladding.ts'
import { beam, block, gunBarrel, hoop, pipe, turned } from '../kit/parts.ts'
import { SWATCH } from '../kit/plating.ts'
import { TONE } from '../kit/tones.ts'

// Whatever is bolted to a flagship and can be shot off again. Meters, up is +Y, guns aim
// towards -Z. Vela polishes everything until it shines, Mara hammers it until it holds.

export const NAVAL_KINDS = ['battery', 'projector', 'reactor'] as const satisfies readonly MountedKind[]
export type NavalKind = (typeof NAVAL_KINDS)[number]

/** The same orange as in the furnaces of The Hunger. */
const FIRE = '#ff6a24'

const ball = (radius: number, sides = 28): BufferGeometry =>
  turned(evenly(0, Math.PI, 15).map((angle) => [-Math.cos(angle) * radius, Math.max(0.02, Math.sin(angle) * radius)] as const), sides)

/** A ring with square edges around the Z axis. */
const band = (radius: number, thickness: number, width: number, sides = 40): BufferGeometry =>
  hoop([[-width / 2, radius], [-width / 2, radius + thickness], [width / 2, radius + thickness], [width / 2, radius]], sides)

const upright = (part: BufferGeometry): BufferGeometry => part.rotateX(-Math.PI / 2)

/** The muzzles sit exactly where the rules let the shots out. */
function addBarrels(part: HullBox, length: number, radius: number, fins: number): void {
  const { x, y, z } = SHIPS.battery.hardpoints[0].position
  part.add('metal', gunBarrel(length, radius, fins).map((piece) => piece.translate(Math.abs(x), y, z)), { color: TONE.steel, mirrored: true })
}

const BUILDERS: Record<Faction, Record<NavalKind, (part: HullBox) => void>> = {
  vela: {
    /** An eye of steel with two lances. The whole ball turns, so it needs no moving joints. */
    battery(part) {
      part.add('paint', ball(9.4), { swatch: SWATCH.main })
      part.add('metal', band(9, 1.1, 2.2).rotateY(Math.PI / 2), { color: TONE.graphite })
      part.add('glow', band(9.9, 0.4, 0.5).rotateY(Math.PI / 2), { color: LAMP.drive })
      part.add('paint', turned([[-0.9, 6.6], [0.9, 6.2], [1.6, 4.4], [1.7, 0.2]], 28).rotateY(Math.PI / 2).translate(8.7, 0, 0), { swatch: SWATCH.second, mirrored: true })
      part.add('paint', block(3, 3.4, 13, 0.5, 0.8).translate(4.2, 3.6, -7), { swatch: SWATCH.accent, mirrored: true })
      addBarrels(part, 20, 0.72, 9)
      part.add('paint', block(0.9, 9, 9, 0.3, 0.55).rotateX(0.5).translate(0, 9.6, 4), { swatch: SWATCH.accent })
      part.add('metal', upright(turned([[-13, 11.4], [-7, 11.4], [-5.6, 10.2], [-5.4, 8]], 28)), { color: TONE.gunmetal })
    },
    /** A lens hanging between three hoops. */
    projector(part) {
      part.add('glow', ball(7.6), { color: LAMP.force })
      for (const [i, turn] of [0, Math.PI / 3, -Math.PI / 3].entries()) {
        part.add('paint', band(20.5, 2.2, 4.4, 44).rotateY(turn), { swatch: i ? SWATCH.main : SWATCH.accent })
        part.add('glow', band(20, 0.5, 0.9, 44).rotateY(turn), { color: LAMP.drive })
      }
      part.add('metal', band(9.4, 0.9, 1.4).rotateX(Math.PI / 2), { color: TONE.titanium })
      for (const way of [1, -1]) {
        part.add('metal', upright(turned([[0, 2], [11, 0.5], [18, 0.16]], 12)).rotateX(way < 0 ? Math.PI : 0).translate(0, way * 21, 0), { color: TONE.steel })
        part.add('metal', beam(at(0, way * 9, 0), at(0, way * 21, 0), 0.9, 0.9), { color: TONE.graphite })
      }
      part.add('metal', beam(at(9, 0, 0), at(21, 0, 0), 0.8, 0.8), { color: TONE.graphite, mirrored: true })
    },
    /** A star under a cage of polished ribs. */
    reactor(part) {
      part.add('glow', ball(27, 36), { color: '#a9dcff' })
      for (let i = 0; i < 9; i++) {
        const rib = pipe([at(0, -31, 21), at(0, -17, 36), at(0, 7, 38), at(0, 27, 27), at(0, 39, 9)], 1.9, 8)
        part.add('paint', rib.rotateY((i / 9) * Math.PI * 2), { swatch: i % 3 ? SWATCH.main : SWATCH.accent })
      }
      part.add('metal', upright(turned([[37, 8], [38, 11], [42, 10], [43, 4], [52, 0.6]], 24)), { color: TONE.titanium })
      part.add('works', upright(hoop([[-36, 24], [-36, 41], [-28, 43], [-26, 38], [-26, 24]], 36)), { color: TONE.gunmetal })
      part.add('glow', upright(band(42.4, 0.7, 1.1)).translate(0, -31, 0), { color: LAMP.drive })
      part.add('metal', upright(band(37.4, 1.5, 2.4, 44)).translate(0, 5, 0), { color: TONE.graphite })
    },
  },
  mara: {
    /** Four barrels in a block of iron. */
    battery(part) {
      part.add('works', turned([[-10, 7], [-9.4, 8.6], [9.4, 8.6], [10, 7]], 20).rotateY(Math.PI / 2), { color: TONE.gunmetal })
      part.add('paint', block(15, 9.6, 17, 1.1, 0.86).translate(0, 1.4, 1), { swatch: SWATCH.main })
      part.add('paint', block(11, 3.2, 11, 0.8, 0.9).translate(0, 7, 2), { swatch: SWATCH.second })
      part.add('paint', block(2.6, 7.4, 13, 0.6, 0.9).translate(8.6, 2.6, -1), { swatch: SWATCH.accent, mirrored: true })
      addBarrels(part, 17, 1.35, 4)
      const { x, y, z } = SHIPS.battery.hardpoints[0].position
      part.add('metal', gunBarrel(14, 1.05, 3).map((piece) => piece.translate(Math.abs(x), y - 4.4, z + 3)), { color: TONE.graphite, mirrored: true })
      part.add('glow', evenly(-3.4, 3.4, 4).map((spot) => block(0.9, 3.4, 0.6, 0.1).translate(spot, 2.6, 9.6)), { color: FIRE })
      part.add('metal', upright(turned([[0, 1.3], [7, 1.1], [7.2, 1.5], [8.4, 1.5], [8.4, 0.9]], 12)).translate(5, 7.4, 6), { color: TONE.soot, mirrored: true })
      part.add('works', upright(turned([[-13, 12.4], [-6, 12.4], [-5, 11], [-4.8, 8]], 16)), { color: TONE.steel })
    },
    /** A boiler with electrodes on both ends. */
    projector(part) {
      part.add('works', upright(turned([[-20, 5], [-18, 12], [-14, 14.6], [14, 14.6], [18, 12], [20, 5]], 20)), { color: TONE.gunmetal })
      for (const y of [-12, -4, 4, 12]) part.add('metal', upright(band(14.4, 2, 1.8, 20)).translate(0, y, 0), { color: TONE.soot })
      for (const y of [-8, 0, 8]) part.add('glow', upright(band(14.4, 0.5, 3, 20)).translate(0, y, 0), { color: FIRE })
      for (let i = 0; i < 6; i++) {
        const turn = (i / 6) * Math.PI * 2
        part.add('paint', block(6.4, 33, 4.4, 0.7, 0.9).translate(0, 0, 17.4).rotateY(turn), { swatch: i % 2 ? SWATCH.main : SWATCH.accent })
        for (const way of [1, -1]) part.add('metal', beam(at(0, way * 16, 17), at(0, way * 27, 4), 1.7, 1.7).rotateY(turn), { color: TONE.titanium })
      }
      for (const way of [1, -1]) part.add('glow', ball(3.6, 14).translate(0, way * 27, 0), { color: FIRE })
    },
    /** A crucible that has been boiling for forty years, held by claws. */
    reactor(part) {
      part.add('glow', ball(30, 30), { color: FIRE })
      for (let i = 0; i < 7; i++) {
        const turn = (i / 7) * Math.PI * 2
        const claw = pipe([at(0, 0, 30), at(0, 34, 26), at(0, 40, 4), at(0, 32, -20), at(0, 20, -33)], 4.2, 8)
        part.add('metal', claw.rotateZ(turn), { color: i % 2 ? TONE.soot : TONE.gunmetal })
        part.add('paint', block(9, 7, 19, 1, 0.8).rotateX(0.12).translate(0, 40, 6).rotateZ(turn), { swatch: i % 2 ? SWATCH.main : SWATCH.accent })
      }
      part.add('metal', band(30, 3.4, 5, 28).translate(0, 0, 12), { color: TONE.graphite })
      part.add('works', hoop([[24, 14], [24, 36], [34, 40], [36, 30], [36, 14]], 28), { color: TONE.steel })
    },
  },
}

export function buildArmament(kind: NavalKind, maker: Faction): HullBox {
  const part = new Assembly<HullLayer>()
  BUILDERS[maker][kind](part)
  return part
}
