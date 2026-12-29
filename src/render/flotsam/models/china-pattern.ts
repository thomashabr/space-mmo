import { CanvasTexture, SRGBColorSpace } from 'three'
import { createDice, type Dice } from '../../ships/kit/dice.ts'

// The painting on the china, done with a brush and two shades of cobalt. One sheet holds
// a band that runs around cups and pots, the face of a plate, and a stroke for handles.

const SIZE = 1024
/** Rows of the sheet, in pixels from the top. */
const BAND_ROWS = [8, 300] as const
const PLATE = { x: 318, y: 668, radius: 310 }
const STROKE_BOX = { x: [668, 1004], y: [380, 470] } as const
const WHITE_SPOT = [840, 620] as const

/** Where the parts lie, as shares of the sheet from its lower left corner. */
export const BAND = [1 - BAND_ROWS[1] / SIZE, 1 - BAND_ROWS[0] / SIZE] as const
export const FACE = { u: PLATE.x / SIZE, v: 1 - PLATE.y / SIZE, radius: PLATE.radius / SIZE }
export const STROKE = { u: STROKE_BOX.x.map((x) => x / SIZE), v: STROKE_BOX.y.map((y) => 1 - y / SIZE) }
export const PLAIN = [WHITE_SPOT[0] / SIZE, 1 - WHITE_SPOT[1] / SIZE] as const

const GLAZE = '#eef1f0'
const COBALT = '#1d3f9a'
const WASH = 'rgba(52, 98, 190, 0.42)'
const DEEP = '#132a6e'

type Brush = CanvasRenderingContext2D

const at = (x: number, y: number, angle: number, reach: number): [number, number] => [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach]

function line(brush: Brush, points: readonly (readonly [number, number])[], width: number, color = COBALT): void {
  brush.beginPath()
  points.forEach(([x, y], i) => (i === 0 ? brush.moveTo(x, y) : brush.lineTo(x, y)))
  Object.assign(brush, { lineWidth: width, strokeStyle: color, lineCap: 'round', lineJoin: 'round' })
  brush.stroke()
}

/** A leaf or a petal: a wash of thin paint with a darker outline that is a little off. */
function petal(brush: Brush, x: number, y: number, angle: number, length: number, width: number): void {
  brush.save()
  brush.translate(x, y)
  brush.rotate(angle)
  const outline = (): void => {
    brush.beginPath()
    brush.moveTo(0, 0)
    brush.bezierCurveTo(length * 0.25, -width, length * 0.8, -width * 0.9, length, 0)
    brush.bezierCurveTo(length * 0.8, width * 0.9, length * 0.25, width, 0, 0)
  }
  outline()
  brush.fillStyle = WASH
  brush.fill()
  brush.translate(length * 0.02, width * 0.06)
  outline()
  Object.assign(brush, { strokeStyle: COBALT, lineWidth: Math.max(1.4, width * 0.13) })
  brush.stroke()
  brush.beginPath()
  brush.moveTo(length * 0.1, 0)
  brush.lineTo(length * 0.72, 0)
  brush.stroke()
  brush.restore()
}

function dot(brush: Brush, x: number, y: number, radius: number, color = COBALT): void {
  brush.beginPath()
  brush.arc(x, y, radius, 0, Math.PI * 2)
  brush.fillStyle = color
  brush.fill()
}

function flower(brush: Brush, x: number, y: number, radius: number, petals: number, turn: number): void {
  for (let i = 0; i < petals; i++) petal(brush, x, y, turn + (i / petals) * Math.PI * 2, radius, radius * 0.4)
  dot(brush, x, y, radius * 0.24, DEEP)
  for (let i = 0; i < petals; i++) dot(brush, ...at(x, y, turn + ((i + 0.5) / petals) * Math.PI * 2, radius * 0.46), radius * 0.06, DEEP)
}

/** A vine with a flower wherever it turns. It meets its own beginning, because it runs around a cup. */
function paintBand(brush: Brush, dice: Dice): void {
  const [top, bottom] = BAND_ROWS
  const middle = (top + bottom) / 2 + 6
  const waves = 4
  const height = 34
  const vine = (x: number): number => middle + Math.sin((x / SIZE) * waves * Math.PI * 2) * height
  line(brush, Array.from({ length: 129 }, (_, i) => [(i / 128) * SIZE, vine((i / 128) * SIZE)] as const), 4.6)
  for (let i = 0; i < waves * 2; i++) {
    const x = ((i + 0.5) / (waves * 2)) * SIZE
    const up = i % 2 === 0 ? -1 : 1
    flower(brush, x, vine(x) - up * -6, i % 2 ? 46 : 54, i % 2 ? 5 : 7, dice() * 3)
    for (const side of [-1, 1]) {
      const root = x + side * 46
      petal(brush, root, vine(root), up * (Math.PI / 2 + side * -0.7), 42, 12)
      petal(brush, root + side * 12, vine(root + side * 12), -up * (Math.PI / 2 + side * 0.5), 32, 10)
    }
  }
  // Rims above and below.
  for (const [y, width] of [[top + 8, 12], [top + 26, 3], [bottom - 12, 9], [bottom - 27, 3]] as const) line(brush, [[-10, y], [SIZE + 10, y]], width, DEEP)
  for (let x = 0; x < SIZE; x += 16) dot(brush, x + 8, top + 38, 3.4)
  for (let x = 0; x < SIZE; x += 32) {
    brush.beginPath()
    brush.arc(x + 16, bottom - 29, 14, Math.PI, 0)
    Object.assign(brush, { strokeStyle: COBALT, lineWidth: 2.6, fillStyle: WASH })
    brush.fill()
    brush.stroke()
  }
}

/** A windmill on a very small planet, and a comet passing by. */
function paintMill(brush: Brush, x: number, y: number, dice: Dice): void {
  const ground = { x, y: y + 250, radius: 214 }
  brush.save()
  brush.beginPath()
  brush.arc(x, y, 146, 0, Math.PI * 2)
  brush.clip()
  dot(brush, ground.x, ground.y, ground.radius, WASH)
  dot(brush, ground.x, ground.y + 20, ground.radius - 8, WASH)
  line(brush, Array.from({ length: 40 }, (_, i) => at(ground.x, ground.y, Math.PI * (1.2 + (i / 39) * 0.6), ground.radius)), 5)
  for (let i = 0; i < 26; i++) {
    const angle = Math.PI * (1.22 + dice() * 0.56)
    const foot = at(ground.x, ground.y, angle, ground.radius - dice() * 40)
    line(brush, [foot, [foot[0] + (dice() - 0.5) * 5, foot[1] - 7 - dice() * 6]], 2.4)
  }
  // The mill itself, a little crooked.
  brush.beginPath()
  brush.moveTo(x - 27, y + 42)
  brush.lineTo(x - 15, y - 32)
  brush.quadraticCurveTo(x, y - 52, x + 15, y - 32)
  brush.lineTo(x + 27, y + 42)
  brush.closePath()
  brush.fillStyle = GLAZE
  brush.fill()
  brush.fillStyle = WASH
  brush.fill()
  Object.assign(brush, { strokeStyle: DEEP, lineWidth: 4 })
  brush.stroke()
  brush.fillStyle = DEEP
  brush.fillRect(x - 6, y + 18, 12, 24)
  brush.fillRect(x - 4, y - 8, 8, 10)
  for (let i = 0; i < 4; i++) {
    const angle = 0.5 + (i / 4) * Math.PI * 2
    const hub: [number, number] = [x, y - 30]
    line(brush, [hub, at(...hub, angle, 74)], 4, DEEP)
    for (let k = 2; k < 9; k++) {
      const rung = at(...hub, angle, k * 8.4)
      line(brush, [rung, at(...rung, angle + Math.PI / 2, 17)], 2)
    }
    const near = at(...hub, angle, 16)
    const far = at(...hub, angle, 70)
    line(brush, [at(...near, angle + Math.PI / 2, 17), at(...far, angle + Math.PI / 2, 17)], 2.4)
  }
  const comet: [number, number] = [x + 84, y - 78]
  for (let i = 0; i < 7; i++) line(brush, [comet, at(...comet, -0.45 - i * 0.075, 58 + dice() * 22)], 2.2)
  dot(brush, ...comet, 8, DEEP)
  for (const [dx, dy, radius] of [[-92, -62, 5], [-64, -100, 3.4], [-112, -8, 3], [28, -112, 4], [108, -20, 3.6], [96, 28, 2.6], [-88, 34, 2.6]] as const) {
    for (let i = 0; i < 3; i++) line(brush, [at(x + dx, y + dy, (i * Math.PI) / 3, radius * 2), at(x + dx, y + dy, (i * Math.PI) / 3 + Math.PI, radius * 2)], 1.9)
  }
  brush.restore()
}

function paintPlate(brush: Brush, dice: Dice): void {
  const { x, y, radius } = PLATE
  const circle = (reach: number, width: number, color = COBALT): void => {
    brush.beginPath()
    brush.arc(x, y, reach, 0, Math.PI * 2)
    Object.assign(brush, { strokeStyle: color, lineWidth: width })
    brush.stroke()
  }
  paintMill(brush, x, y, dice)
  circle(radius - 6, 11, DEEP)
  circle(radius - 22, 2.6)
  circle(192, 2.6)
  circle(158, 6, DEEP)
  circle(150, 2)
  const panels = 8
  for (let i = 0; i < panels; i++) {
    const turn = (i / panels) * Math.PI * 2
    flower(brush, ...at(x, y, turn, 240), 40, 6, turn)
    const between = turn + Math.PI / panels
    const heart = at(x, y, between, 238)
    for (const lean of [-0.85, 0, 0.85]) petal(brush, ...at(...heart, between + Math.PI, 26), between + lean, 56, 13)
    for (const side of [-1, 1]) petal(brush, ...heart, between + side * 1.9, 30, 9)
  }
  for (let i = 0; i < 48; i++) {
    const turn = (i / 48) * Math.PI * 2
    brush.beginPath()
    brush.arc(...at(x, y, turn, radius - 24), 12, turn + Math.PI / 2, turn + Math.PI * 1.5)
    Object.assign(brush, { strokeStyle: COBALT, lineWidth: 2 })
    brush.stroke()
    dot(brush, ...at(x, y, turn, 175), i % 2 ? 3 : 5)
  }
}

export function paintChina(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const brush = canvas.getContext('2d')
  if (!brush) throw new Error('No 2D canvas available.')
  const dice = createDice(1653)
  brush.fillStyle = GLAZE
  brush.fillRect(0, 0, SIZE, SIZE)
  paintBand(brush, dice)
  paintPlate(brush, dice)
  // Along a handle the brush is lifted now and then.
  const { x: [left, right], y: [upper, lower] } = STROKE_BOX
  for (let i = 0; i < 7; i++) petal(brush, left + (i / 7) * (right - left), upper, 0, ((right - left) / 7) * 0.94, 24)
  line(brush, [[left - 20, lower - 10], [right + 20, lower - 10]], 3)
  const pattern = new CanvasTexture(canvas)
  pattern.colorSpace = SRGBColorSpace
  pattern.anisotropy = 8
  return pattern
}
