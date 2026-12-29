import { type BufferGeometry, Matrix4, Vector3 } from 'three'
import { at, type HullBox, LAMP, planted } from '../../ships/hulls/fittings.ts'
import { evenly } from '../../ships/kit/cladding.ts'
import { around, beam, block, hoop, pipe, turned } from '../../ships/kit/parts.ts'
import { SWATCH } from '../../ships/kit/plating.ts'
import { TONE } from '../../ships/kit/tones.ts'
import { createBuilding } from '../../structures/building.ts'

// Cargo and machines that somebody has lost, in meters. Paint in the main color takes the
// tint of the single thing, everything else is the same on all of them.

/** Hot light wants to kill us, and this is what it looks like on a tank. */
const DANGER = '#ff5a24'

/** Corner posts, rails and castings around a box. */
function addFrame(box: HullBox, [w, h, l]: readonly [number, number, number], thick: number): void {
  const [x, y, z] = [(w - thick) / 2, (h - thick) / 2, (l - thick) / 2]
  const sides = [-1, 1]
  box.add('paint', sides.flatMap((a) => sides.map((b) => block(thick, h, thick, 0.08).translate(a * x, 0, b * z))), { swatch: SWATCH.main })
  box.add('paint', sides.flatMap((a) => sides.map((b) => block(thick * 0.8, thick * 0.8, l, 0.08).translate(a * x, b * y, 0))), { swatch: SWATCH.main })
  box.add('paint', sides.flatMap((a) => sides.map((b) => block(w, thick * 0.8, thick * 0.8, 0.08).translate(0, a * y, b * z))), { swatch: SWATCH.main })
  const castings = sides.flatMap((a) => sides.flatMap((b) => sides.map((c) => block(thick * 1.25, thick * 1.1, thick * 1.5, 0.1).translate(a * x, b * y, c * z))))
  box.add('metal', castings, { color: TONE.gunmetal })
}

/** One of a hundred containers that once stood in the hold of a freighter. */
export function buildCrate(): HullBox {
  const box = createBuilding()
  const size = [6, 6.4, 15] as const
  const [w, h, l] = size
  box.add('paint', block(w - 0.7, h - 0.7, l - 0.6, 0.1), { swatch: SWATCH.main })
  addFrame(box, size, 0.7)
  const ribs = evenly(-l / 2 + 1.1, l / 2 - 1.1, 12)
  box.add('paint', ribs.map((z) => block(w - 0.16, h - 1.5, 0.52, 0.14).translate(0, 0, z)), { swatch: SWATCH.main })
  box.add('paint', ribs.filter((_, i) => i % 2 === 0).map((z) => block(w - 1.5, h - 0.2, 0.6, 0.14).translate(0, 0, z)), { swatch: SWATCH.main })
  // Doors with bars that nobody has opened yet.
  const door = l / 2 - 0.1
  box.add('paint', [-1, 1].map((side) => block(2.36, h - 1.6, 0.26, 0.06).translate(side * 1.25, 0, door)), { swatch: SWATCH.second })
  box.add('metal', [-1.9, -0.62, 0.62, 1.9].map((x) => beam(at(x, 1.2 - h / 2, door + 0.24), at(x, h / 2 - 1.2, door + 0.24), 0.16, 0.16)), { color: TONE.steel })
  box.add('metal', [-1.9, -0.62, 0.62, 1.9].map((x) => block(0.9, 0.2, 0.16, 0.03).translate(x + 0.2, -0.5, door + 0.36)), { color: TONE.steel })
  // Where it was meant to go.
  box.add('paint', [-1, 1].map((side) => block(0.12, 1.5, 3.4, 0.03).translate((side * w) / 2, 1.3, -3.6)), { swatch: SWATCH.accent })
  box.add('paint', [-1, 1].map((side) => block(0.12, 0.34, 5.2, 0.03).translate((side * w) / 2, -1.9, -2.8)), { swatch: SWATCH.accent })
  box.add('glow', block(0.4, 0.16, 0.1, 0.02).translate(1.9, h / 2 - 0.36, l / 2 + 0.02), { color: LAMP.drive })
  return box
}

/** Something that must not leak, in a frame that must not break. */
export function buildTankCrate(): HullBox {
  const box = createBuilding()
  const size = [6, 6.4, 15] as const
  addFrame(box, size, 0.62)
  const [, h, l] = size
  box.add('paint', turned([[-6.9, 0.4], [-6.6, 1.5], [-5.9, 2.3], [-5.2, 2.6], [5.2, 2.6], [5.9, 2.3], [6.6, 1.5], [6.9, 0.4]], 22), { swatch: SWATCH.second })
  box.add('metal', [-3.6, 0, 3.6].map((z) => hoop([[z - 0.22, 2.58], [z - 0.18, 2.78], [z + 0.18, 2.78], [z + 0.22, 2.58]], 22)), { color: TONE.steel })
  box.add('paint', [-1, 1].flatMap((end) => [-1, 1].map((side) => beam(at(side * 2.6, -h / 2 + 0.5, end * (l / 2 - 0.4)), at(-side * 2.6, h / 2 - 0.5, end * (l / 2 - 0.4)), 0.34, 0.34))), { swatch: SWATCH.main })
  box.add('metal', turned([[0, 0.9], [0.5, 0.9], [0.56, 0.6], [1, 0.55], [1.04, 0.8], [1.2, 0.8]], 14).rotateX(-Math.PI / 2).translate(0, 2.2, 1.6), { color: TONE.titanium })
  box.add('works', pipe([at(0, 3, 1.6), at(1.4, 3.05, 2.4), at(2.4, 1.6, 4.6), at(2.5, -1, 6.6)], 0.2, 7), { color: TONE.copper })
  box.add('glow', block(0.4, 0.16, 0.1, 0.02).translate(-1.9, h / 2 - 0.3, l / 2 + 0.02), { color: LAMP.drive })
  return box
}

/** One wing of solar cells, reaching out along +X. The last leaves are gone or hang by a hinge. */
function addWing(box: HullBox, leaves: number, broken: boolean, turn: Matrix4): void {
  const put = (part: BufferGeometry) => part.applyMatrix4(turn)
  box.add('metal', put(beam(at(1.4, 0, 0), at(3.4, 0, 0), 0.34, 0.34)), { color: TONE.steel })
  for (let i = 0; i < leaves; i++) {
    const hangs = broken && i === leaves - 1
    const hinge = new Matrix4().makeTranslation(3.4 + i * 4.3, 0, 0).multiply(new Matrix4().makeRotationZ(hangs ? -0.95 : 0.05 * (i % 2 ? 1 : -1)))
    const leaf = (part: BufferGeometry) => put(part.applyMatrix4(hinge))
    box.add('paint', [-1, 1].map((half) => leaf(block(3.86, 0.1, 2.5, 0.02).translate(2.05, 0, half * 1.33))), { swatch: SWATCH.accent })
    box.add('metal', [-2.68, 0, 2.68].map((z) => leaf(beam(at(0.05, 0, z), at(4.05, 0, z), 0.13, 0.2))), { color: TONE.steel })
    box.add('metal', evenly(0.1, 4, 4).map((x) => leaf(beam(at(x, 0.03, -2.6), at(x, 0.03, 2.6), 0.07, 0.12))), { color: TONE.titanium })
  }
}

/** It still listens, but nobody has called for a hundred years. */
export function buildSatellite(): HullBox {
  const box = createBuilding()
  box.add('metal', block(2.8, 3.1, 4.6, 0.24), { color: '#c79a45' })
  box.add('metal', [-1.5, 0, 1.5].map((z) => block(2.96, 3.24, 0.18, 0.05).translate(0, 0, z)), { color: TONE.graphite })
  box.add('works', block(2.1, 0.5, 2.4, 0.08).translate(0, -1.7, 0.4), { color: TONE.steel })
  box.add('works', block(1.2, 1, 0.6, 0.06).translate(0.5, 0.4, -2.5), { color: TONE.gunmetal })
  addWing(box, 3, true, new Matrix4())
  addWing(box, 3, false, new Matrix4().makeRotationY(Math.PI))
  const dish = planted(at(0.3, 0.9, -0.5).normalize(), at(0, 1.7, -0.9))
  box.add('metal', [turned([[0, 0.24], [1.1, 0.2]], 10).rotateX(-Math.PI / 2), turned([[1.05, 0.3], [1.1, 0.8], [1.5, 1.8], [2.05, 2.5], [2.15, 2.5], [1.66, 1.8], [1.3, 0.8], [1.24, 0.1]], 24).rotateX(-Math.PI / 2), turned([[1.2, 0.1], [2.7, 0.06], [2.74, 0.24], [2.95, 0.24]], 8).rotateX(-Math.PI / 2)].map((part) => part.applyMatrix4(dish)), { color: '#c4c8c6' })
  box.add('metal', turned([[2.2, 0.5], [2.5, 0.36], [3.3, 0.86], [3.34, 0.8], [2.6, 0.24]], 14), { color: TONE.graphite })
  box.add('metal', [pipe([at(0.9, 1.5, 1.8), at(1.8, 4.4, 2.5)], 0.05, 4), pipe([at(-0.9, 1.5, 1.8), at(-2.1, 4.1, 2.7)], 0.05, 4), pipe([at(0, -1.9, 1.2), at(0.2, -5.4, 1.9)], 0.06, 4)], { color: TONE.steel })
  box.add('glow', [block(0.3, 0.3, 0.3, 0.05).translate(0.2, -5.5, 1.92), block(0.36, 0.12, 0.1, 0.02).translate(-0.8, 1.2, -2.35)], { color: LAMP.drive })
  return box
}

/** Whoever built it has painted a warning on it, and was right. */
export function buildFuelTank(): HullBox {
  const box = createBuilding()
  box.add('paint', turned([[-9.4, 0.5], [-9, 2], [-8, 3.6], [-6.6, 4.5], [6.6, 4.5], [8, 3.6], [9, 2], [9.4, 0.5]], 28), { swatch: SWATCH.main })
  box.add('paint', [-4.7, 4.7].map((z) => hoop([[z - 0.9, 4.46], [z - 0.86, 4.6], [z + 0.86, 4.6], [z + 0.9, 4.46]], 28)), { swatch: SWATCH.accent })
  // A belt of teeth, black on orange.
  box.add('paint', [-4.7, 4.7].flatMap((z) => around(block(0.9, 0.12, 1.5, 0.02).translate(0, 4.62, z), 12)), { swatch: SWATCH.dark })
  box.add('metal', [-7, -2.4, 2.4, 7].map((z) => hoop([[z - 0.24, 4.3], [z - 0.2, 4.86], [z + 0.2, 4.86], [z + 0.24, 4.3]], 28)), { color: TONE.gunmetal })
  box.add('metal', around(beam(at(0, 5.05, -8.4), at(0, 5.05, 8.4), 0.42, 0.42), 4, Math.PI / 4), { color: TONE.gunmetal })
  box.add('works', [turned([[8.9, 1.5], [9.9, 1.5], [10, 1.1], [10.9, 1], [10.94, 1.4], [11.4, 1.4], [11.44, 0.5]], 16), ...around(turned([[-0.5, 0.34], [0.5, 0.34]], 8).rotateX(-Math.PI / 2).translate(0, 1.9, 9.7), 3)], { color: TONE.steel })
  box.add('works', [pipe([at(0, 1.2, 10.2), at(2.6, 3.4, 9.4), at(3.6, 4.2, 6), at(3.6, 4.2, -5), at(1.4, 2.4, -9.2)], 0.26, 7), pipe([at(-1, -0.6, 10.2), at(-3.6, -3, 8.8), at(-4.3, -3, 3), at(-4.4, -2.6, -2)], 0.2, 7)], { color: TONE.copper })
  box.add('glow', [-1, 1].flatMap((end) => around(block(0.5, 0.36, 0.5, 0.08).translate(0, 5.36, end * 7), 4, Math.PI / 4)), { color: DANGER })
  return box
}

const ball = (radius: number): BufferGeometry =>
  turned(evenly(-80, 80, 9).map((degrees) => [Math.sin((degrees * Math.PI) / 180) * radius, Math.cos((degrees * Math.PI) / 180) * radius] as const), 20)

/** The same corner of a frame somewhere else along it. */
const onRail = ({ x, y }: Vector3, z: number): Vector3 => at(x, y, z)

/** Four spheres in a cage, for whatever would rather be a gas. */
export function buildFuelCluster(): HullBox {
  const box = createBuilding()
  const places = [at(0, 3.4, -4), at(3.1, -2, -4.4), at(-3.1, -2, -3.6), at(0, 0.4, 4.6)]
  places.forEach(({ x, y, z }, i) => {
    const radius = i === 3 ? 4.3 : 3.2
    box.add('paint', ball(radius).translate(x, y, z), { swatch: i === 3 ? SWATCH.main : SWATCH.second })
    box.add('paint', hoop([[-0.5, radius * 0.96], [-0.46, radius * 1.03], [0.46, radius * 1.03], [0.5, radius * 0.96]], 20).translate(x, y, z), { swatch: SWATCH.accent })
    box.add('works', turned([[0, 0.5], [0.7, 0.5], [0.74, 0.8], [1, 0.8]], 10).translate(x, y, z + radius * 0.98), { color: TONE.steel })
  })
  const rail = [at(5.2, 4.8, 0), at(-5.2, 4.8, 0), at(-5.2, -4.8, 0), at(5.2, -4.8, 0)]
  for (const [i, corner] of rail.entries()) {
    const next = rail[(i + 1) % 4]
    box.add('metal', beam(onRail(corner, -8.4), onRail(corner, 9.4), 0.5, 0.5), { color: TONE.gunmetal })
    box.add('metal', [-8.4, 0.2, 9.4].map((z) => beam(onRail(corner, z), onRail(next, z), 0.42, 0.42)), { color: TONE.gunmetal })
    if (i % 2 === 0) box.add('metal', beam(onRail(corner, -8.4), onRail(next, 0.2), 0.26, 0.26), { color: TONE.steel })
  }
  box.add('works', [pipe([at(0, 3.4, -0.4), at(0.4, 2.4, 1), at(0, 0.6, 1.4)], 0.3, 7), pipe([at(3.1, -2, -1), at(2.4, -1.6, 0.6), at(0.8, -0.4, 1.6)], 0.3, 7), pipe([at(-3.1, -2, -0.4), at(-2.4, -1.4, 0.8), at(-0.8, -0.2, 1.6)], 0.3, 7)], { color: TONE.copper })
  box.add('glow', rail.flatMap(({ x, y }) => [-8.4, 9.4].map((z) => block(0.7, 0.7, 0.5, 0.08).translate(x, y, z))), { color: DANGER })
  return box
}

/** Somebody got away in it. The seat is empty and the light is still on. */
export function buildPod(): HullBox {
  const box = createBuilding()
  box.add('paint', turned([[-4.9, 1.1], [-4.7, 1.45], [-1.6, 2.6], [2.2, 3.7], [2.9, 3.85]], 26), { swatch: SWATCH.main })
  box.add('paint', hoop([[1.3, 3.46], [1.32, 3.72], [2.3, 3.96], [2.34, 3.7]], 26), { swatch: SWATCH.accent })
  box.add('metal', turned([[2.86, 3.9], [3.2, 4.12], [3.7, 3.9], [4.3, 3], [4.7, 1.7], [4.82, 0.3]], 26), { color: TONE.soot })
  box.add('metal', turned([[-5.6, 0.7], [-5.5, 1.2], [-4.9, 1.25], [-4.7, 1.45]], 18), { color: TONE.steel })
  // Three portholes around the cone, a door on the fourth side.
  const lean = new Matrix4().makeRotationX(0.29)
  const portholes = [turned([[0, 0.92], [0.22, 0.92], [0.24, 0.66], [0.06, 0.62]], 14).rotateX(-Math.PI / 2), turned([[0.04, 0.6], [0.08, 0.1]], 12).rotateX(-Math.PI / 2)].map((part) => part.applyMatrix4(lean).translate(0, 2.72, -0.9))
  box.add('metal', [1, 2, 3].map((side) => portholes[0].clone().rotateZ((side * Math.PI) / 2)), { color: TONE.titanium })
  box.add('glow', [1, 2, 3].map((side) => portholes[1].clone().rotateZ((side * Math.PI) / 2)), { color: LAMP.cabin })
  box.add('paint', block(2.1, 0.3, 3.1, 0.12).applyMatrix4(lean).translate(0, 3, -0.2), { swatch: SWATCH.second })
  box.add('metal', [-0.8, 0.8].map((x) => pipe([at(x, 2.55, -2), at(x, 3.1, -1.8), at(x, 3.6, 0.4), at(x, 3.4, 0.9)], 0.07, 5)), { color: TONE.steel })
  box.add('works', around(block(1, 0.7, 1.4, 0.1).translate(0, 4.05, 2.5), 4, Math.PI / 4), { color: TONE.gunmetal })
  box.add('metal', pipe([at(0, 0.4, -5.5), at(0.1, 0.9, -7.6)], 0.06, 5), { color: TONE.steel })
  box.add('glow', block(0.5, 0.5, 0.5, 0.1).translate(0.1, 1, -7.8), { color: LAMP.drive })
  return box
}
