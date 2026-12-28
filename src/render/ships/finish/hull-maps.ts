import {
  CanvasTexture, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, type Texture,
  Vector2, WebGLRenderTarget, type WebGLRenderer,
} from 'three'
import { random as nextRandom } from '../../../sim/random.ts'

// The surface of big ships, from armor plates down to rivets. It is drawn as heights and
// materials on a canvas and turned into light and shade by the graphics card. Three tiles
// cover everything: calm armor, crowded machinery and rows of windows.

/** Length of one tile in meters. */
export const HULL_TILE = 12

export interface HullMaps {
  /** Red and green lean the surface, blue is shade in crevices and alpha the height. */
  relief: Texture
  /** Red is the tone of a panel, green its roughness, blue bare metal and alpha lamps and windows. */
  matter: Texture
}

type Box = readonly [x: number, y: number, width: number, height: number]
type Dice = () => number

function createDice(seed: number): Dice {
  const state = { randomState: seed }
  return () => nextRandom(state)
}

const inset = ([x, y, width, height]: Box, by: number): Box => [x + by, y + by, width - by * 2, height - by * 2]

/** Cuts a box into smaller ones. `calm` boxes sometimes stay large. */
function split([x, y, width, height]: Box, smallest: number, calm: number, dice: Dice): Box[] {
  const lengthwise = width > height * (0.75 + dice() * 0.5)
  const side = lengthwise ? width : height
  if (side < smallest * 2 || (side < smallest * 4 && dice() < calm)) return [[x, y, width, height]]
  const at = side * (0.26 + dice() * 0.48)
  const halves: Box[] = lengthwise
    ? [[x, y, at, height], [x + at, y, width - at, height]]
    : [[x, y, width, at], [x, y + at, width, height - at]]
  return halves.flatMap((half) => split(half, smallest, calm, dice))
}

/** Heights and materials are drawn together, so that both always agree. Everything is measured in meters. */
class Drawing {
  readonly heights: CanvasRenderingContext2D
  readonly matter: CanvasRenderingContext2D
  readonly lamps: CanvasRenderingContext2D
  private readonly all: CanvasRenderingContext2D[]
  private readonly size: number

  constructor(size: number) {
    this.size = size
    this.all = Array.from({ length: 3 }, () => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No 2D canvas available.')
      context.scale(size / HULL_TILE, size / HULL_TILE)
      return context
    })
    ;[this.heights, this.matter, this.lamps] = this.all
    this.lamps.fillStyle = '#000'
    this.lamps.fillRect(0, 0, HULL_TILE, HULL_TILE)
  }

  /** Runs once for each side of the tile a shape might stick out of. */
  private everywhere([x, y, width, height]: Box, paint: () => void): void {
    for (const dx of x < 0 ? [0, HULL_TILE] : x + width > HULL_TILE ? [0, -HULL_TILE] : [0]) {
      for (const dy of y < 0 ? [0, HULL_TILE] : y + height > HULL_TILE ? [0, -HULL_TILE] : [0]) {
        for (const context of this.all) {
          context.save()
          context.translate(dx, dy)
        }
        paint()
        for (const context of this.all) context.restore()
      }
    }
  }

  /** A raised or sunken patch. `tone` 0.5 is the plain color, `metal` 1 shows no paint at all. */
  slab(box: Box, { height, tone, rough = 0.5, metal = 0, corner = 0 }: { height: number; tone?: number; rough?: number; metal?: number; corner?: number }): void {
    this.everywhere(box, () => {
      this.heights.fillStyle = grey(height)
      fillBox(this.heights, box, corner)
      if (tone === undefined) return
      this.matter.fillStyle = `rgb(${byte(tone)} ${byte(rough)} ${byte(metal)})`
      fillBox(this.matter, box, corner)
    })
  }

  /** A groove along the outline of a box. */
  seam(box: Box, width: number, height: number): void {
    this.everywhere(box, () => {
      this.heights.strokeStyle = grey(height)
      this.heights.lineWidth = width
      this.heights.strokeRect(...box)
    })
  }

  disc(x: number, y: number, radius: number, { height, tone, rough = 0.45, metal = 1 }: { height: number; tone?: number; rough?: number; metal?: number }): void {
    this.everywhere([x - radius, y - radius, radius * 2, radius * 2], () => {
      this.heights.fillStyle = grey(height)
      dot(this.heights, x, y, radius)
      if (tone === undefined) return
      this.matter.fillStyle = `rgb(${byte(tone)} ${byte(rough)} ${byte(metal)})`
      dot(this.matter, x, y, radius)
    })
  }

  /** `kind` 1 is a warm window, 0.5 a cool lamp. */
  light(box: Box, kind: number): void {
    this.everywhere(box, () => {
      this.lamps.fillStyle = grey(kind)
      this.lamps.fillRect(...box)
    })
  }

  textures(): [CanvasTexture, CanvasTexture, CanvasTexture] {
    return this.all.map(({ canvas }) => {
      const texture = new CanvasTexture(canvas)
      texture.wrapS = texture.wrapT = RepeatWrapping
      texture.minFilter = texture.magFilter = LinearFilter
      texture.generateMipmaps = false
      return texture
    }) as [CanvasTexture, CanvasTexture, CanvasTexture]
  }

  /** Meters covered by one pixel. */
  get pixel(): number {
    return HULL_TILE / this.size
  }
}

const byte = (value: number): number => Math.max(0, Math.min(255, Math.round(value * 255)))
const grey = (value: number): string => `rgb(${byte(value)} ${byte(value)} ${byte(value)})`

function dot(context: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.fill()
}

/** A box with its corners cut off. */
/** Fills a box, with its corners cut off if they are given a size. */
function fillBox(context: CanvasRenderingContext2D, box: Box, corner: number): void {
  context.beginPath()
  if (corner > 0) cutBox(context, box, corner)
  else context.rect(...box)
  context.fill()
}

function cutBox(context: CanvasRenderingContext2D, [x, y, width, height]: Box, corner: number): void {
  const c = Math.min(corner, width / 3, height / 3)
  context.moveTo(x + c, y)
  context.lineTo(x + width - c, y)
  context.lineTo(x + width, y + c)
  context.lineTo(x + width, y + height - c)
  context.lineTo(x + width - c, y + height)
  context.lineTo(x + c, y + height)
  context.lineTo(x, y + height - c)
  context.lineTo(x, y + c)
}

const WHOLE: Box = [0, 0, HULL_TILE, HULL_TILE]
const PLAIN = 0.55

/** Large panels with hatches, vents and rivets. Most of it stays calm, otherwise nothing would stand out. */
function drawArmor(drawing: Drawing, dice: Dice): void {
  const { pixel } = drawing
  drawing.slab(WHOLE, { height: PLAIN, tone: 0.5 })
  for (const panel of split(WHOLE, 1.15, 0.3, dice)) {
    const height = PLAIN + (dice() - 0.5) * 0.07
    const tone = 0.5 + (dice() - 0.5) * 0.3 + (dice() < 0.12 ? -0.16 : 0)
    drawing.slab(panel, { height, tone, rough: 0.42 + dice() * 0.26, metal: dice() < 0.07 ? 0.9 : 0 })
    drawing.seam(panel, Math.max(0.03, pixel * 2), 0.2)
    for (const piece of dice() < 0.62 ? split(inset(panel, 0.05), 0.42, 0.42, dice) : []) {
      const [, , width, depth] = piece
      const inner = tone + (dice() - 0.5) * 0.13
      drawing.slab(piece, { height: height + (dice() - 0.5) * 0.045, tone: inner, rough: 0.4 + dice() * 0.3 })
      drawing.seam(piece, Math.max(0.014, pixel * 1.2), 0.38)
      if (Math.min(width, depth) > 0.3) furnish(drawing, piece, height, inner, dice)
    }
    rivets(drawing, inset(panel, 0.075), 0.16 + dice() * 0.1, height, dice)
  }
}

function furnish(drawing: Drawing, box: Box, height: number, tone: number, dice: Dice): void {
  const [x, y, width, depth] = box
  const roll = dice()
  if (roll < 0.16) vent(drawing, inset(box, Math.min(width, depth) * 0.2), dice)
  else if (roll < 0.28) {
    const hatch = inset(box, Math.min(width, depth) * 0.18)
    drawing.slab(hatch, { height: height + 0.05, tone: tone - 0.05, corner: 0.06 })
    drawing.slab(inset(hatch, 0.05), { height: height + 0.02, tone: tone + 0.04, corner: 0.05 })
    drawing.disc(x + width / 2, y + depth / 2, 0.035, { height: 0.3, tone: 0.3 })
  } else if (roll < 0.36) {
    const strip: Box = [x + width * 0.12, y + depth * 0.4, width * 0.76, Math.min(0.09, depth * 0.2)]
    drawing.slab(strip, { height: 0.24, tone: 0.2, metal: 1 })
    for (let i = 0; i < 6; i++) drawing.slab([strip[0] + ((i + 0.2) * strip[2]) / 6, strip[1] + 0.015, (strip[2] / 6) * 0.6, strip[3] - 0.03], { height: 0.5, tone: 0.36, metal: 1 })
  } else if (roll < 0.42) {
    const across = Math.min(width, depth) * 0.26
    drawing.disc(x + width / 2, y + depth / 2, across, { height: 0.32, tone: 0.3 })
    drawing.disc(x + width / 2, y + depth / 2, across * 0.76, { height: 0.62, tone: 0.42 })
    drawing.disc(x + width / 2, y + depth / 2, across * 0.36, { height: 0.36, tone: 0.24 })
  }
}

function vent(drawing: Drawing, box: Box, dice: Dice): void {
  const [x, y, width, depth] = box
  drawing.slab(box, { height: 0.16, tone: 0.16, metal: 1, rough: 0.6 })
  const lengthwise = width > depth
  const count = Math.max(3, Math.round((lengthwise ? width : depth) / (0.05 + dice() * 0.03)))
  for (let i = 0; i < count; i++) {
    const t = (i + 0.25) / count
    drawing.slab(lengthwise ? [x + t * width, y, (width / count) * 0.5, depth] : [x, y + t * depth, width, (depth / count) * 0.5], { height: 0.55, tone: 0.34, metal: 1 })
  }
}

function rivets(drawing: Drawing, [x, y, width, depth]: Box, spacing: number, height: number, dice: Dice): void {
  if (dice() < 0.45) return
  const radius = Math.max(0.011, drawing.pixel * 0.9)
  const [columns, rows] = [Math.floor(width / spacing), Math.floor(depth / spacing)]
  const lean = height + (dice() < 0.5 ? 0.09 : -0.12)
  for (let i = 0; i <= columns; i++) for (const edge of [y, y + depth]) drawing.disc(x + (i / Math.max(columns, 1)) * width, edge, radius, { height: lean })
  for (let i = 1; i < rows; i++) for (const edge of [x, x + width]) drawing.disc(edge, y + (i / rows) * depth, radius, { height: lean })
}

/** What hides under the armor: tanks, boxes, ducts and pipes in many layers, like a city seen from above. */
function drawWorks(drawing: Drawing, dice: Dice): void {
  drawing.slab(WHOLE, { height: 0.12, tone: 0.2, metal: 1, rough: 0.6 })
  const layers = [
    { count: 130, size: [0.7, 2.4], height: [0.18, 0.34] },
    { count: 420, size: [0.28, 1.1], height: [0.28, 0.56] },
    { count: 1100, size: [0.09, 0.5], height: [0.4, 0.78] },
    { count: 1500, size: [0.05, 0.2], height: [0.5, 0.95] },
  ] as const
  for (const { count, size: [small, large], height: [low, high] } of layers) {
    for (let i = 0; i < count; i++) {
      const long = small + dice() ** 2 * (large - small)
      const wide = long * (0.25 + dice() * 0.6)
      const lengthwise = dice() < 0.64
      const [width, depth] = lengthwise ? [long, wide] : [wide, long]
      const box: Box = [dice() * HULL_TILE, dice() * HULL_TILE, width, depth]
      const height = low + dice() * (high - low)
      const tone = 0.24 + dice() * 0.34
      const metal = dice() < 0.24 ? 0 : 1
      drawing.slab(box, { height, tone, metal, rough: 0.36 + dice() * 0.34, corner: dice() < 0.5 ? wide * 0.14 : 0 })
      if (long > 0.34 && dice() < 0.4) vent(drawing, inset(box, wide * 0.16), dice)
      else if (long > 0.22 && dice() < 0.5) drawing.slab(inset(box, wide * 0.17), { height: height + (dice() - 0.35) * 0.2, tone: tone + (dice() - 0.5) * 0.18, metal })
      if (large < 0.6 && dice() < 0.035) drawing.light([box[0], box[1], Math.min(0.09, width), Math.min(0.05, depth)], dice() < 0.7 ? 1 : 0.5)
    }
  }
  for (let i = 0; i < 34; i++) {
    const [x, y] = [dice() * HULL_TILE, dice() * HULL_TILE]
    const radius = 0.02 + dice() * 0.05
    const [long, lengthwise] = [1 + dice() * 4, dice() < 0.72]
    const lines = 1 + Math.floor(dice() * 4)
    for (let k = 0; k < lines; k++) {
      const shift = k * radius * 2.6
      const [tone, height] = [0.3 + dice() * 0.3, 0.6 + dice() * 0.3]
      for (const [grow, lift] of [[1, -0.12], [0.62, -0.03], [0.28, 0]]) {
        const wide = radius * 2 * grow
        const offset = shift + radius - wide / 2
        drawing.slab(lengthwise ? [x, y + offset, long, wide] : [x + offset, y, wide, long], { height: height + lift, tone, metal: 1, rough: 0.34 })
      }
    }
  }
}

/** Decks full of cabins. Only some of the crew are awake. */
function drawDecks(drawing: Drawing, dice: Dice): void {
  drawArmor(drawing, dice)
  const DECK = 0.75
  for (let deck = 0; deck < HULL_TILE / DECK; deck++) {
    const y = (deck + 0.5) * DECK
    if (dice() < 0.3) continue
    drawing.slab([0, y - 0.17, HULL_TILE, 0.34], { height: 0.42, tone: 0.32, rough: 0.5, metal: 0.4 })
    let x = dice()
    while (x < HULL_TILE - 0.3) {
      const cabins = 2 + Math.floor(dice() * 9)
      const lit = dice() < 0.62
      for (let i = 0; i < cabins && x < HULL_TILE - 0.2; i++, x += 0.19) {
        const window: Box = [x, y - 0.065, 0.115, 0.13]
        drawing.slab(window, { height: 0.2, tone: 0.1, rough: 0.1, metal: 0.6 })
        if (lit && dice() < 0.8) drawing.light(window, 0.72 + dice() * 0.28)
      }
      x += 0.3 + dice() * 1.4
    }
  }
}

const DEVELOP = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 outRelief;
layout(location = 1) out vec4 outMatter;
in vec2 vUv;
uniform sampler2D tHeight, tMatter, tLamps;
uniform vec2 uTexel;
uniform float uRelief;
float heightAt(vec2 at) { return texture(tHeight, at).r; }
/** Rounded edges catch far more light than sharp ones */
float soft(vec2 at, float reach) {
  float sum = heightAt(at) * 2.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; sum += heightAt(at + vec2(cos(a), sin(a)) * uTexel * reach); }
  return sum / 10.0;
}
vec2 leanAt(vec2 at, float reach) {
  vec2 e = uTexel * reach;
  return vec2(soft(at - vec2(e.x, 0.0), reach) - soft(at + vec2(e.x, 0.0), reach), soft(at - vec2(0.0, e.y), reach) - soft(at + vec2(0.0, e.y), reach)) / reach;
}
vec2 hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float noise(vec2 p, float cells) {
  p *= cells; vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  #define CELL(o) hash(mod(i + o, cells) + cells).x
  return mix(mix(CELL(vec2(0, 0)), CELL(vec2(1, 0)), f.x), mix(CELL(vec2(0, 1)), CELL(vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 lean = leanAt(vUv, 1.2) * 0.7 + leanAt(vUv, 3.0) * 0.6;
  float here = heightAt(vUv), shade = 0.0, total = 0.0;
  for (int i = 0; i < 40; i++) {
    float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 40.0), w = 1.0 - 0.6 * r;
    shade += clamp((heightAt(vUv + vec2(cos(a), sin(a)) * r * 0.022) - here) * 3.2 - 0.03, 0.0, 1.0) * w; total += w;
  }
  shade = 1.0 - min(shade / total * 1.5, 0.92);
  vec3 matter = texture(tMatter, vUv).rgb;
  float smudge = noise(vUv, 7.0) * 0.5 + noise(vUv, 19.0) * 0.3 + noise(vUv, 53.0) * 0.2;
  float grain = noise(vUv, 211.0);
  // Grime runs along the ship because that is where it always flies.
  float streak = noise(vec2(vUv.x * 0.25, vUv.y), 96.0) * 0.6 + noise(vec2(vUv.x * 0.25, vUv.y), 40.0) * 0.4;
  float tone = matter.r + (smudge - 0.5) * 0.16 + (streak - 0.5) * 0.10 + (grain - 0.5) * 0.05;
  float rough = matter.g + (smudge - 0.5) * 0.42 + (grain - 0.5) * 0.10;
  vec2 n = clamp(lean * uRelief, -1.0, 1.0);
  outRelief = vec4(n * 0.5 + 0.5, shade, here);
  outMatter = vec4(clamp(tone, 0.0, 1.0), clamp(rough, 0.06, 1.0), matter.b, texture(tLamps, vUv).r);
}
`

type Draw = (drawing: Drawing, dice: Dice) => void

function develop(renderer: WebGLRenderer, size: number, draw: Draw, seed: number, relief: number): HullMaps {
  const drawing = new Drawing(size)
  draw(drawing, createDice(seed))
  const [heights, matter, lamps] = drawing.textures()
  const target = new WebGLRenderTarget(size, size, { count: 2, format: RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 8 })
  const material = new ShaderMaterial({
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    uniforms: { tHeight: { value: heights }, tMatter: { value: matter }, tLamps: { value: lamps }, uTexel: { value: new Vector2(1 / size, 1 / size) }, uRelief: { value: relief } },
    vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: DEVELOP,
  })
  const scene = new Scene()
  const sheet = new Mesh(new PlaneGeometry(2, 2), material)
  sheet.frustumCulled = false
  scene.add(sheet)
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.render(scene, new OrthographicCamera())
  renderer.setRenderTarget(previous)
  for (const picture of [heights, matter, lamps]) picture.dispose()
  material.dispose()
  sheet.geometry.dispose()
  return { relief: target.textures[0], matter: target.textures[1] }
}

export interface HullSurfaces {
  armor: HullMaps
  works: HullMaps
  decks: HullMaps
}

export const createHullSurfaces = (renderer: WebGLRenderer, size: number): HullSurfaces => ({
  armor: develop(renderer, size, drawArmor, 7, 5.5),
  works: develop(renderer, size, drawWorks, 23, 3.6),
  decks: develop(renderer, size, drawDecks, 41, 5.5),
})
