import {
  type BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DepthTexture,
  DoubleSide,
  FloatType,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  Points,
  Scene,
  ShaderMaterial,
  Sphere,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'

// Soft shade in gaps, under wings and between engines. It never changes, so it is
// measured once while loading: the ship is looked at from many sides, and a corner
// that few of them can see is dark. Afterwards it costs nothing, even on a phone.

const VIEWS = 72
const RESOLUTION = 1024
const ROW = 512

// Preparing a shader takes longer than all the work it does here, so both are kept for the next ship.
const BLOCKER = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false, blending: NoBlending })
const RECEIVER = createReceiverMaterial()

/** Writes the shade into the second value of `aFinish`. All given shapes shade each other. */
export function bakeOcclusion(renderer: WebGLRenderer, shapes: BufferGeometry[]): void {
  const job = new ShadeJob(renderer, shapes, VIEWS)
  while (!job.isMeasured) job.work()
  job.collect()
}

/**
 * The same bit by bit, for hulls that get ready while somebody is flying. Neither sending
 * millions of corners to the graphics card nor waiting for its answer may stop the picture.
 */
export class ShadeJob {
  private readonly renderer: WebGLRenderer
  /** Whatever has not reached the graphics card yet. */
  private readonly cargo: BufferAttribute[]
  private readonly viewsPerStep: number
  private readonly bounds: Sphere
  private readonly depth = createDepthTarget()
  private readonly blockers = new Scene()
  private readonly receivers: Receiver[]
  private readonly camera: OrthographicCamera
  private view = 0

  constructor(renderer: WebGLRenderer, shapes: BufferGeometry[], viewsPerStep: number) {
    this.renderer = renderer
    this.cargo = shapes.flatMap(({ attributes }) => Object.values(attributes) as BufferAttribute[])
    this.viewsPerStep = viewsPerStep
    this.bounds = boundsOf(shapes)
    this.receivers = shapes.map(createReceiver)
    this.blockers.add(...shapes.map((shape) => new Mesh(shape, BLOCKER)))
    const { radius } = this.bounds
    this.camera = new OrthographicCamera(-radius, radius, radius, -radius, 0, radius * 2)
  }

  /** The light has been added up, but only the graphics card knows it yet. */
  get isMeasured(): boolean {
    return this.view === VIEWS
  }

  work(): void {
    const { renderer } = this
    const previous = renderer.getRenderTarget()
    const clearColor = renderer.getClearColor(new Color())
    const clearAlpha = renderer.getClearAlpha()
    renderer.setClearColor('#000000', 0)
    if (this.cargo.length > 0) this.bringIn(this.cargo.shift()!)
    else for (let i = 0; i < this.viewsPerStep && !this.isMeasured; i++) this.look(this.view++)
    renderer.setRenderTarget(previous)
    renderer.setClearColor(clearColor, clearAlpha)
  }

  /** Drawing nothing at all is enough to send the corners on their way. */
  private bringIn(corners: BufferAttribute): void {
    const parcel = new BufferGeometry().setAttribute('position', corners)
    parcel.setDrawRange(0, 0)
    // Colors and the like would make a strange sphere.
    parcel.boundingSphere = new Sphere()
    const mesh = new Mesh(parcel, BLOCKER)
    mesh.frustumCulled = false
    this.renderer.setRenderTarget(this.depth)
    this.renderer.render(mesh, this.camera)
  }

  private look(view: number): void {
    const { renderer, bounds, camera, depth } = this
    const direction = directionOf(view)
    camera.position.copy(bounds.center).addScaledVector(direction, bounds.radius)
    camera.up.set(0, Math.abs(direction.y) > 0.9 ? 0 : 1, Math.abs(direction.y) > 0.9 ? 1 : 0)
    camera.lookAt(bounds.center)
    camera.updateMatrixWorld()
    renderer.setRenderTarget(depth)
    renderer.clear()
    renderer.render(this.blockers, camera)
    const { uniforms } = RECEIVER
    uniforms.uDepth.value = depth.depthTexture
    uniforms.uSpan.value = bounds.radius * 2
    uniforms.uDirection.value = direction
    for (const { scene, rows, target } of this.receivers) {
      uniforms.uRows.value = rows
      renderer.setRenderTarget(target)
      if (view === 0) renderer.clear()
      renderer.render(scene, camera)
    }
    uniforms.uDepth.value = null
  }

  /** Waits for the graphics card and writes down what it has measured. */
  collect(): void {
    for (const { target, rows, write } of this.receivers) {
      const pixels = new Uint8Array(ROW * rows * 4)
      this.renderer.readRenderTargetPixels(target, 0, 0, ROW, rows, pixels)
      write(pixels)
    }
    this.cleanUp()
  }

  /** The same, but the game goes on in the meantime. */
  async collectLater(): Promise<void> {
    const pictures = this.receivers.map(({ target, rows }) => this.renderer.readRenderTargetPixelsAsync(target, 0, 0, ROW, rows, new Uint8Array(ROW * rows * 4)))
    for (const [i, pixels] of (await Promise.all(pictures)).entries()) this.receivers[i].write(pixels as Uint8Array)
    this.cleanUp()
  }

  private cleanUp(): void {
    for (const { target } of this.receivers) target.dispose()
    this.depth.depthTexture?.dispose()
    this.depth.dispose()
  }
}

function boundsOf(shapes: BufferGeometry[]): Sphere {
  const bounds = new Sphere().makeEmpty()
  for (const shape of shapes) {
    shape.computeBoundingSphere()
    if (shape.boundingSphere) bounds.union(shape.boundingSphere)
  }
  return bounds
}

function createDepthTarget(): WebGLRenderTarget {
  const depthTexture = new DepthTexture(RESOLUTION, RESOLUTION, FloatType)
  depthTexture.minFilter = depthTexture.magFilter = NearestFilter
  return new WebGLRenderTarget(RESOLUTION, RESOLUTION, { depthTexture })
}

/** Evenly spread directions around the ship. */
function directionOf(view: number): Vector3 {
  const y = 1 - ((view + 0.5) / VIEWS) * 2
  const ring = Math.sqrt(1 - y * y)
  const angle = view * Math.PI * (3 - Math.sqrt(5))
  return new Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
}

/** Every corner of a shape gets one pixel, in which the light it receives adds up. */
function createReceiverMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uDepth: { value: null },
      uDirection: { value: new Vector3() },
      uSpan: { value: 1 },
      uRows: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    vertexShader: /* glsl */ `
      uniform sampler2D uDepth;
      uniform vec3 uDirection;
      uniform float uSpan, uRows;
      varying float vLight;
      void main() {
        // A step away from the surface, so that it does not shade itself.
        vec3 lifted = position + normal * 0.03 + uDirection * 0.02;
        vec3 seen = (projectionMatrix * viewMatrix * vec4(lifted, 1.0)).xyz * 0.5 + 0.5;
        float open = step(seen.z - 0.012 / uSpan, texture2D(uDepth, seen.xy).r);
        // Directions cover the whole sphere, and a flat open surface gathers a quarter of them.
        vLight = open * max(dot(normal, uDirection), 0.0) * ${(4 / VIEWS).toFixed(6)};
        ivec2 pixel = ivec2(gl_VertexID % ${ROW}, gl_VertexID / ${ROW});
        gl_Position = vec4((vec2(pixel) + 0.5) / vec2(${ROW}.0, uRows) * 2.0 - 1.0, 0.0, 1.0);
        gl_PointSize = 1.0;
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      void main() {
        gl_FragColor = vec4(vLight);
      }`,
  })
}

interface Receiver {
  scene: Scene
  rows: number
  target: WebGLRenderTarget
  /** Hands the shade over to the shape it belongs to. */
  write(pixels: Uint8Array): void
}

function createReceiver(shape: BufferGeometry): Receiver {
  const { count } = shape.getAttribute('position')
  const rows = Math.ceil(count / ROW)
  const target = new WebGLRenderTarget(ROW, rows, { depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter })
  const points = new Points(shape, RECEIVER)
  points.frustumCulled = false
  const scene = new Scene()
  scene.add(points)
  const write = (pixels: Uint8Array): void => {
    const finish = shape.getAttribute('aFinish') as BufferAttribute
    for (let i = 0; i < count; i++) finish.setY(i, pixels[i * 4] / 255)
    finish.needsUpdate = true
  }
  return { scene, rows, target, write }
}
