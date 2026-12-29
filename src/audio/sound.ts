import type { HudFrame } from '../hud/frame.ts'
import { CAGE, NOVA } from '../sim/config.ts'
import type { Vec3 } from '../sim/math.ts'
import type { GunId, Loot, RaidStage, WarStage, World, WorldEvent } from '../sim/types.ts'
import { breakSound, hitSound } from './flotsam-sounds.ts'
import type { Chord, Rush, Tone } from './notes.ts'

/** Beyond this distance a sound is silent. */
const EARSHOT = 1400
/** Giants are heard across the whole place. */
const GIANT_EARSHOT = 5200
const GIANT_EVENTS: ReadonlySet<WorldEvent['type']> = new Set([
  'giantAlerted', 'giantCracked', 'giantDestroyed', 'gateLit',
  'raidStage', 'ringFired', 'cageStarted', 'cageClosed', 'novaStarted', 'novaBurst', 'shelterMelted', 'birdCracked', 'dashStarted', 'emberEaten', 'eggLaid',
  'salvoFired', 'giantLeft', 'warStage',
])
/** Ships that come out of a jump or leave are noticed from afar. */
const WARP_EARSHOT = 3600
const VOLUME = 0.55
/** Hertz, a pentatonic scale. Any of its notes go together. */
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568]
/** Milliseconds after which the scale starts over. */
const SCALE_PAUSE = 700
/** Fast guns would turn the ringing of a bell into a roar, so it only rings again after this many milliseconds. */
const RING_PAUSE = 130

function earshotOf(event: WorldEvent): number {
  if (GIANT_EVENTS.has(event.type)) return GIANT_EARSHOT
  return event.type === 'warped' ? WARP_EARSHOT : EARSHOT
}

/** Where a sound comes from. Whatever has no place is heard everywhere. */
function spotOf(event: WorldEvent): Vec3 | null {
  if ('position' in event) return event.position
  if (event.type === 'rockBroken') return event.rock.position
  return event.type === 'flotsamBroken' ? event.flotsam.position : null
}

/** What our own guns sound like from the seat of the pilot. */
const GUN_SOUNDS: Record<GunId, { tones: Tone[]; rush: Rush }> = {
  hail: {
    tones: [{ type: 'triangle', from: 920, to: 190, seconds: 0.085, volume: 0.2 }],
    rush: { filter: 'highpass', from: 2600, to: 1500, seconds: 0.045, volume: 0.07 },
  },
  cloudburst: {
    tones: [{ type: 'triangle', from: 260, to: 62, seconds: 0.17, volume: 0.36 }],
    rush: { filter: 'bandpass', from: 2400, to: 420, seconds: 0.2, volume: 0.5 },
  },
  thunder: {
    tones: [
      { type: 'sine', from: 150, to: 34, seconds: 0.42, volume: 0.6 },
      { type: 'triangle', from: 420, to: 90, seconds: 0.1, volume: 0.2 },
    ],
    rush: { filter: 'lowpass', from: 1500, to: 130, seconds: 0.36, volume: 0.42 },
  },
  lightning: {
    tones: [
      { type: 'sawtooth', from: 3200, to: 110, seconds: 0.2, volume: 0.14 },
      { type: 'sine', from: 96, to: 40, seconds: 0.32, volume: 0.42 },
    ],
    rush: { filter: 'highpass', from: 7000, to: 1400, seconds: 0.24, volume: 0.3 },
  },
  balllightning: {
    tones: [
      { type: 'sine', from: 190, to: 640, seconds: 0.34, volume: 0.34 },
      { type: 'sawtooth', from: 96, to: 210, seconds: 0.4, volume: 0.08 },
    ],
    rush: { filter: 'bandpass', from: 900, to: 4200, seconds: 0.32, volume: 0.3 },
  },
}

/** All sounds are synthesized, so the game loads no audio files. */
export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private engine: { tone: GainNode; air: GainNode; filter: BiquadFilterNode; airFilter: BiquadFilterNode } | null = null
  private drill: { volume: GainNode; pitch: AudioParam } | null = null
  /** Tones that are still rising. */
  private readonly warnings = new Set<GainNode>()
  private enabled: boolean
  private wasLocked = false
  private wasBoosting = false
  private scale = 0
  private lastCatch = 0
  private lastRing = 0

  constructor(enabled: boolean) {
    this.enabled = enabled
  }

  /** Browsers allow sound only after a click or a tap. */
  unlock(): void {
    if (!this.context) this.build()
    void this.context?.resume()
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    this.fade(enabled ? VOLUME : 0)
  }

  /** Nothing must hum on while the game is paused. */
  setFlying(flying: boolean): void {
    if (flying) return
    this.setEngine(0, 0)
    this.setDrill(0, 0)
    this.hush()
  }

  /** Cuts off every tone that announces something, because it is not going to happen any more. */
  private hush(): void {
    if (!this.context) return
    const now = this.context.currentTime
    for (const { gain } of this.warnings) gain.cancelScheduledValues(now).setTargetAtTime(0, now, 0.04)
    this.warnings.clear()
  }

  private build(): void {
    const context = new AudioContext()
    this.context = context
    this.master = context.createGain()
    this.master.gain.value = this.enabled ? VOLUME : 0
    // Many shots and blasts at once would clip without a limiter.
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -14
    limiter.ratio.value = 8
    this.master.connect(limiter).connect(context.destination)

    this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    this.buildEngine(context, this.master, this.noise)
    this.buildDrill(context, this.master)
  }

  /** The mining beam: two detuned saws that rise as a piece comes loose. */
  private buildDrill(context: AudioContext, output: AudioNode): void {
    const volume = context.createGain()
    volume.gain.value = 0
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 900
    filter.Q.value = 1.4
    const pitch = context.createConstantSource()
    pitch.offset.value = 0
    pitch.start()
    for (const frequency of [174, 175.6, 349]) {
      const oscillator = context.createOscillator()
      oscillator.type = 'sawtooth'
      oscillator.frequency.value = frequency
      pitch.connect(oscillator.detune)
      oscillator.connect(filter)
      oscillator.start()
    }
    filter.connect(volume).connect(output)
    this.drill = { volume, pitch: pitch.offset }
  }

  private setDrill(volume: number, drilled: number): void {
    if (!this.context || !this.drill) return
    const now = this.context.currentTime
    this.drill.volume.gain.setTargetAtTime(volume, now, 0.05)
    this.drill.pitch.setTargetAtTime(drilled * 700, now, 0.03)
  }

  private buildEngine(context: AudioContext, output: AudioNode, noise: AudioBuffer): void {
    const tone = context.createGain()
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    for (const [type, frequency] of [['sawtooth', 54], ['sawtooth', 54.6], ['sine', 27]] as const) {
      const oscillator = context.createOscillator()
      oscillator.type = type
      oscillator.frequency.value = frequency
      oscillator.connect(filter)
      oscillator.start()
    }
    const air = context.createGain()
    const airFilter = context.createBiquadFilter()
    airFilter.type = 'bandpass'
    airFilter.Q.value = 0.6
    const hiss = context.createBufferSource()
    hiss.buffer = noise
    hiss.loop = true
    hiss.connect(airFilter).connect(air).connect(output)
    hiss.start()
    filter.connect(tone).connect(output)
    tone.gain.value = air.gain.value = 0
    this.engine = { tone, air, filter, airFilter }
  }

  private fade(volume: number): void {
    if (this.context && this.master) this.master.gain.setTargetAtTime(volume, this.context.currentTime, 0.04)
  }

  private setEngine(tone: number, air: number, pace = 0): void {
    if (!this.context || !this.engine) return
    const now = this.context.currentTime
    this.engine.tone.gain.setTargetAtTime(tone, now, 0.08)
    this.engine.air.gain.setTargetAtTime(air, now, 0.12)
    this.engine.filter.frequency.setTargetAtTime(140 + pace * 420, now, 0.1)
    this.engine.airFilter.frequency.setTargetAtTime(320 + pace * 900, now, 0.15)
  }

  update(frame: HudFrame): void {
    this.setDrill(frame.alive && frame.deposit && frame.deposit.drilled > 0 ? 0.07 : 0, frame.deposit?.drilled ?? 0)
    if (!frame.alive) {
      this.setEngine(0, 0)
      return
    }
    // From inside the hull the engine is deeper and closer.
    const effort = frame.pace + frame.cruise * 2.6
    this.setEngine(0.035 + effort * 0.03 + frame.seat * 0.02, 0.008 + effort * 0.03, effort)
    if (frame.boosting && !this.wasBoosting) {
      this.rush({ filter: 'bandpass', from: 260, to: 2100, seconds: 0.55, volume: 0.4 })
    }
    this.wasBoosting = frame.boosting
    const locked = frame.lock === 1 && frame.missiles > 0
    if (locked && !this.wasLocked) {
      this.tone({ type: 'square', from: 1480, to: 1480, seconds: 0.05, volume: 0.05 })
      this.tone({ type: 'square', from: 1980, to: 1980, seconds: 0.09, volume: 0.05, delay: 0.08 })
    }
    this.wasLocked = locked
  }

  react(events: WorldEvent[], world: World, myId: number): void {
    const me = world.ships.find((ship) => ship.id === myId)
    for (const event of events) {
      const spot = spotOf(event)
      const distance = me && spot ? Math.hypot(spot.x - me.position.x, spot.y - me.position.y, spot.z - me.position.z) : 0
      const loudness = Math.max(0, 1 - distance / earshotOf(event)) ** 2
      // In a battle somebody is always after the pilot.
      if (event.type === 'enemiesAlerted' && world.war) continue
      if (loudness > 0.01) this.play(event, loudness, myId)
    }
  }

  private play(event: WorldEvent, loudness: number, myId: number): void {
    const wobble = 0.96 + Math.random() * 0.08
    switch (event.type) {
      case 'gunFired':
        if (event.gun && event.shipId === myId) this.playGun(event.gun)
        else this.tone({ type: 'sawtooth', from: 430 * wobble, to: 110, seconds: 0.13, volume: 0.12 * loudness })
        break
      case 'shellExploded':
        this.rush({ filter: 'lowpass', from: 1300, to: 80, seconds: 0.55, volume: 0.5 * loudness })
        this.tone({ type: 'sine', from: 110, to: 36, seconds: 0.4, volume: 0.4 * loudness })
        break
      case 'missileFired':
        this.rush({ filter: 'bandpass', from: 320, to: 1900, seconds: 0.7, volume: 0.45 * loudness })
        break
      case 'missileExploded':
        this.rush({ filter: 'lowpass', from: 1500, to: 90, seconds: 0.7, volume: 0.6 * loudness })
        break
      case 'shipHit':
        if (event.shipId === myId) this.playWound(event.onShield)
        else if (event.attackerId === myId) this.tone({ type: 'sine', from: 1500, to: 1250, seconds: 0.035, volume: 0.09 })
        break
      case 'shieldDown':
        if (event.shipId === myId) this.tone({ type: 'sawtooth', from: 620, to: 70, seconds: 0.55, volume: 0.16 })
        break
      case 'shipDestroyed':
        if (event.shipId === myId) this.hush()
        this.rush({ filter: 'lowpass', from: 1900, to: 60, seconds: 1.6, volume: 0.35 + 0.65 * loudness })
        this.tone({ type: 'sine', from: 92, to: 26, seconds: 1.1, volume: 0.25 + 0.45 * loudness })
        break
      case 'collision':
        if (event.shipId !== myId) break
        this.rush({ filter: 'lowpass', from: 700, to: 80, seconds: 0.35, volume: 0.7 })
        break
      case 'enemiesAlerted':
        if (event.preyId !== myId) break
        this.tone({ type: 'triangle', from: 110, to: 110, seconds: 1.3, volume: 0.22 })
        this.tone({ type: 'triangle', from: 164.8, to: 164.8, seconds: 1.2, volume: 0.16, delay: 0.16 })
        break
      case 'warped':
        if (event.way === 'in') {
          this.rush({ filter: 'lowpass', from: 2600, to: 140, seconds: 0.9, volume: 0.5 * loudness })
          this.tone({ type: 'sine', from: 210, to: 52, seconds: 0.7, volume: 0.4 * loudness })
        } else {
          this.rush({ filter: 'bandpass', from: 260, to: 3000, seconds: 0.8, volume: 0.45 * loudness })
          this.tone({ type: 'sine', from: 58, to: 240, seconds: 0.6, volume: 0.35 * loudness })
        }
        break
      case 'cargoSold':
        if (event.shipId !== myId) break
        // The crates let go, fly over and turn into money.
        for (const delay of [0, 0.1, 0.17]) this.tone({ type: 'square', from: 180, to: 80, seconds: 0.05, volume: 0.11, delay })
        this.melody('sine', [1047, 1319, 1568, 2093, 2637], 0.07, 0.35, 0.07)
        break
      case 'traderSaved':
        if (event.shipId === myId) this.melody('triangle', [440, 554, 659, 880], 0.09, 0.9, 0.12)
        break
      case 'flockAngered':
        if (event.shipId !== myId) break
        for (const delay of [0, 0.36, 0.72]) {
          this.tone({ type: 'square', from: 622, to: 622, seconds: 0.17, volume: 0.06, delay })
          this.tone({ type: 'square', from: 466, to: 466, seconds: 0.17, volume: 0.06, delay: delay + 0.18 })
        }
        break
      case 'deflected':
        if (event.attackerId === myId) this.tone({ type: 'sine', from: 2300 * wobble, to: 1700, seconds: 0.12, volume: 0.07 })
        break
      case 'pieceMined':
        this.rush({ filter: 'bandpass', from: 2600, to: 700, seconds: 0.16, volume: 0.24 * loudness })
        this.tone({ type: 'triangle', from: 1250 * wobble, to: 620, seconds: 0.09, volume: 0.13 * loudness })
        break
      case 'rockBroken':
        this.rush({ filter: 'lowpass', from: 1500, to: 90, seconds: 0.5 + event.rock.radius * 0.012, volume: 0.7 * loudness })
        this.tone({ type: 'sine', from: 130 - event.rock.radius, to: 34, seconds: 0.5, volume: 0.5 * loudness })
        break
      case 'flotsamHit':
        if (performance.now() - this.lastRing < RING_PAUSE) break
        this.lastRing = performance.now()
        this.playChord(hitSound(event.flotsam), loudness)
        break
      case 'flotsamBroken':
        this.playChord(breakSound(event.flotsam), loudness)
        break
      case 'tankExploded':
        this.rush({ filter: 'lowpass', from: 2400, to: 50, seconds: 1.5, volume: 0.95 * loudness })
        this.tone({ type: 'sine', from: 96, to: 24, seconds: 1.2, volume: 0.6 * loudness })
        break
      case 'collected':
        if (event.shipId === myId) this.playCatch(event.item)
        break
      case 'jumpStarted':
        if (event.shipId === myId) this.tone({ type: 'sawtooth', from: 58, to: 230, seconds: 2.4, volume: 0.07 })
        break
      case 'signalFound':
        for (const [i, frequency] of [880, 1174.7].entries()) this.tone({ type: 'sine', from: frequency, to: frequency, seconds: 0.5, volume: 0.12, delay: i * 0.13 })
        break
      case 'rushStarted':
        if (event.shipId === myId) this.tone({ type: 'sawtooth', from: 70, to: 260, seconds: 1.1, volume: 0.07 })
        break
      case 'jumpLaunched':
      case 'rushLaunched':
        if (event.shipId !== myId) break
        this.rush({ filter: 'lowpass', from: 300, to: 3200, seconds: 1.5, volume: 0.55 })
        this.tone({ type: 'sine', from: 40, to: 120, seconds: 1.3, volume: 0.5 })
        break
      case 'arrived':
      case 'rushStopped':
        if (event.shipId !== myId) break
        this.rush({ filter: 'lowpass', from: 2400, to: 120, seconds: 1.1, volume: 0.4 })
        this.tone({ type: 'sine', from: 130, to: 48, seconds: 0.9, volume: 0.35 })
        break
      case 'giantAlerted':
        for (const frequency of [46, 69.3, 92.5]) this.tone({ type: 'sawtooth', from: frequency, to: frequency * 0.94, seconds: 2.6, volume: 0.11 })
        break
      case 'heartExposed':
        this.tone({ type: 'sawtooth', from: 740, to: 60, seconds: 0.9, volume: 0.13 })
        this.melody('triangle', [392, 523, 784], 0.09, 0.5, 0.12)
        break
      case 'giantCracked':
        this.rush({ filter: 'lowpass', from: 1300, to: 70, seconds: 0.9, volume: 0.6 * loudness })
        break
      case 'giantDestroyed':
        this.rush({ filter: 'lowpass', from: 2600, to: 40, seconds: 4.2, volume: 0.35 + 0.65 * loudness })
        this.tone({ type: 'sine', from: 70, to: 20, seconds: 3.2, volume: 0.7 })
        break
      case 'discharged':
        this.rush({ filter: 'highpass', from: 5200 * wobble, to: 2600, seconds: 0.05, volume: 0.09 * loudness })
        break
      case 'raidStage':
        this.playStage(event.stage)
        break
      case 'ringFired':
        this.rush({ filter: 'bandpass', from: 240, to: 1100, seconds: 1.1, volume: 0.4 * loudness })
        this.tone({ type: 'sine', from: 170, to: 74, seconds: 0.9, volume: 0.35 * loudness })
        break
      case 'ringPassed':
        if (event.shipId === myId) this.melody('sine', [659, 988, 1319], 0.045, 0.5, 0.12)
        break
      case 'cageStarted':
        for (const delay of [0, 0.42, 0.84]) this.tone({ type: 'square', from: 311, to: 330, seconds: 0.3, volume: 0.05, delay })
        this.tone({ type: 'sawtooth', from: 70, to: 420, seconds: CAGE.aimSeconds + CAGE.closeSeconds, volume: 0.09 })
        break
      case 'cageClosed':
        this.rush({ filter: 'highpass', from: 900, to: 5200, seconds: 0.4, volume: 0.45 * loudness })
        this.tone({ type: 'sawtooth', from: 520, to: 48, seconds: 0.5, volume: 0.2 * loudness })
        break
      case 'novaStarted':
        // The closer the flash, the higher the tone. Whoever is hiding can hear it coming.
        for (const frequency of [55, 82.4]) this.tone({ type: 'sawtooth', from: frequency, to: frequency * 9, seconds: NOVA.chargeSeconds, volume: 0.08, rises: true })
        break
      case 'novaBurst':
        this.rush({ filter: 'lowpass', from: 5200, to: 50, seconds: 3.8, volume: 1 })
        this.tone({ type: 'sine', from: 84, to: 20, seconds: 3, volume: 0.9 })
        break
      case 'shelterMelted':
        this.rush({ filter: 'bandpass', from: 5200, to: 900, seconds: 1.5, volume: 0.3 * loudness })
        break
      case 'birdCracked':
        this.rush({ filter: 'lowpass', from: 1500, to: 70, seconds: 0.8, volume: 0.5 * loudness })
        break
      case 'dashStarted':
        this.tone({ type: 'sawtooth', from: 1500 * wobble, to: 240, seconds: 0.8, volume: 0.14 })
        this.rush({ filter: 'bandpass', from: 2800, to: 420, seconds: 0.9, volume: 0.6 })
        break
      case 'emberEaten':
        this.melody('triangle', [523, 415, 311], 0.07, 0.3, 0.12)
        break
      case 'eggLaid':
        this.melody('sine', [1047, 1319, 1568, 2093], 0.16, 1.8, 0.06)
        break
      case 'spoilsTaken':
        if (event.shipId === myId) this.melody('triangle', [262, 392, 523, 659, 784, 1047], 0.11, 2.2, 0.13)
        break
      case 'questFinished':
        if (event.shipId === myId) this.melody('triangle', [523, 659, 784], 0.1, 0.8, 0.13)
        break
      case 'levelUp':
        if (event.shipId === myId) this.melody('triangle', [392, 523, 659, 1046], 0.09, 1.1, 0.13)
        break
      case 'gateLit':
        this.rush({ filter: 'lowpass', from: 200, to: 2800, seconds: 2.6, volume: 0.4 })
        this.melody('sine', [196, 294, 392, 587, 784], 0.16, 3.4, 0.13)
        break
      case 'salvoFired':
        // The guns of a flagship hum for a second, and then the sky tears.
        this.tone({ type: 'sawtooth', from: 46, to: 128, seconds: 1.1, volume: 0.12 * loudness, rises: true })
        this.tone({ type: 'sine', from: 92, to: 24, seconds: 1.7, volume: 0.55 * loudness, delay: 1.1 })
        this.rush({ filter: 'lowpass', from: 2300, to: 70, seconds: 1.8, volume: 0.5 * loudness, delay: 1.1 })
        break
      case 'orderGiven':
        this.melody('triangle', [392, 392, 587], 0.11, 0.3, 0.09)
        break
      case 'orderClosed':
        this.melody('sine', event.hasWon ? [587, 784, 1175] : [392, 330, 262], 0.1, 0.5, 0.1)
        break
      case 'giantLeft':
        this.tone({ type: 'sine', from: 38, to: 210, seconds: 1.9, volume: 0.4 * loudness })
        this.rush({ filter: 'bandpass', from: 180, to: 3400, seconds: 2.2, volume: 0.45 * loudness })
        break
      case 'warStage':
        this.playWar(event.stage)
        break
      case 'warPaid':
        if (event.shipId === myId) this.melody('sine', [1047, 1319, 1568, 2093], 0.07, 0.4, 0.06)
        break
      case 'gatePassed':
        if (event.shipId !== myId) break
        this.rush({ filter: 'bandpass', from: 700, to: 2600, seconds: 0.9, volume: 0.3 })
        this.melody('sine', [784, 587, 392], 0.12, 1.8, 0.1)
        break
    }
  }

  /** Trumpets of a kind. */
  private playWar(stage: WarStage): void {
    switch (stage) {
      case 'breach':
        this.tone({ type: 'sawtooth', from: 74, to: 31, seconds: 1.9, volume: 0.18 })
        this.rush({ filter: 'lowpass', from: 3400, to: 60, seconds: 2.4, volume: 0.6 })
        this.melody('triangle', [196, 247, 294, 392], 0.12, 1.4, 0.12)
        break
      case 'won':
        this.melody('triangle', [262, 330, 392, 523, 659, 784], 0.12, 2.4, 0.13)
        break
      case 'lost':
        this.melody('triangle', [392, 370, 330, 262], 0.2, 2, 0.11)
        break
    }
  }

  /** The voice of the Firebird. */
  private playStage(stage: RaidStage): void {
    switch (stage) {
      case 'waking':
        for (const frequency of [41, 61.7, 82.5]) this.tone({ type: 'sawtooth', from: frequency, to: frequency * 2.02, seconds: 4.2, volume: 0.1, rises: true })
        this.rush({ filter: 'lowpass', from: 120, to: 1500, seconds: 4.4, volume: 0.5 })
        break
      case 'opening':
        this.tone({ type: 'sawtooth', from: 310, to: 44, seconds: 1.7, volume: 0.16 })
        this.rush({ filter: 'bandpass', from: 500, to: 2400, seconds: 1.6, volume: 0.35 })
        break
      case 'falling':
        for (const frequency of [330, 494]) this.tone({ type: 'sawtooth', from: frequency, to: 38, seconds: 4.6, volume: 0.1 })
        break
      case 'ashes':
        this.rush({ filter: 'lowpass', from: 3200, to: 40, seconds: 4.6, volume: 1 })
        this.tone({ type: 'sine', from: 74, to: 20, seconds: 3.6, volume: 0.8 })
        break
      case 'phoenix':
        for (const frequency of [220, 331]) this.tone({ type: 'sawtooth', from: frequency, to: frequency * 4, seconds: 0.9, volume: 0.1 })
        this.rush({ filter: 'bandpass', from: 300, to: 3600, seconds: 1.2, volume: 0.6 })
        break
      case 'won':
        this.rush({ filter: 'lowpass', from: 2600, to: 60, seconds: 2.4, volume: 0.7 })
        this.melody('triangle', [392, 523, 659, 784], 0.14, 1.8, 0.12)
        break
    }
  }

  private melody(type: OscillatorType, notes: readonly number[], gap: number, seconds: number, volume: number): void {
    for (const [i, frequency] of notes.entries()) this.tone({ type, from: frequency, to: frequency, seconds, volume, delay: i * gap })
  }

  playGun(gun: GunId): void {
    const { tones, rush } = GUN_SOUNDS[gun]
    // No two shots sound exactly the same.
    const wobble = 0.96 + Math.random() * 0.08
    for (const tone of tones) this.tone({ ...tone, from: tone.from * wobble })
    this.rush(rush)
  }

  /** An engine runs up on the test stand. */
  playRev(): void {
    this.rush({ filter: 'bandpass', from: 240, to: 1500, seconds: 1.5, volume: 0.3 })
    this.tone({ type: 'sawtooth', from: 48, to: 124, seconds: 1.3, volume: 0.09 })
  }

  /** The torque wrench clicks twice, then something of value changes hands. */
  playMounted(): void {
    for (const delay of [0, 0.09]) this.tone({ type: 'square', from: 210, to: 92, seconds: 0.05, volume: 0.13, delay })
    this.rush({ filter: 'bandpass', from: 3400, to: 1200, seconds: 0.09, volume: 0.24 })
  }

  playMoney(): void {
    this.melody('sine', [1568, 2093, 2637], 0.055, 0.32, 0.07)
  }

  /** Every kind of loot rings differently. What follows in quick succession climbs a scale, so a good haul turns into a tune. */
  private playCatch(item: Loot): void {
    const now = performance.now()
    this.scale = now - this.lastCatch < SCALE_PAUSE ? Math.min(this.scale + 1, SCALE.length - 1) : 0
    this.lastCatch = now
    const note = SCALE[this.scale]
    switch (item) {
      case 'xp':
        this.tone({ type: 'sine', from: note, to: note * 1.02, seconds: 0.16, volume: 0.045 })
        break
      case 'carats':
        this.melody('sine', [note * 2, note * 3], 0.035, 0.26, 0.05)
        break
      case 'scrap':
        this.rush({ filter: 'bandpass', from: 3100, to: 1700, seconds: 0.06, volume: 0.2 })
        this.tone({ type: 'square', from: 340, to: 210, seconds: 0.07, volume: 0.06 })
        break
      case 'coil':
        this.melody('triangle', [392, 587], 0.06, 0.3, 0.11)
        break
      case 'seed':
        this.melody('sine', [784, 1175, 1568, 2349], 0.08, 1.3, 0.09)
        break
      default:
        this.melody('sine', [880, 1318], 0.05, 0.11, 0.1)
    }
  }

  /** The crackle before somebody speaks over the radio. A call for help starts with an alarm. */
  playRadio(isUrgent: boolean): void {
    this.rush({ filter: 'bandpass', from: 1900, to: 1500, seconds: 0.12, volume: 0.12 })
    if (isUrgent) this.melody('square', [880, 698, 880, 698], 0.15, 0.12, 0.055)
    else this.melody('square', [990, 1320], 0.07, 0.05, 0.03)
  }

  private playWound(onShield: boolean): void {
    if (onShield) {
      this.tone({ type: 'sine', from: 540, to: 210, seconds: 0.16, volume: 0.2 })
      this.rush({ filter: 'bandpass', from: 2400, to: 900, seconds: 0.1, volume: 0.14 })
      return
    }
    this.tone({ type: 'sine', from: 130, to: 45, seconds: 0.2, volume: 0.5 })
    this.rush({ filter: 'lowpass', from: 900, to: 160, seconds: 0.16, volume: 0.4 })
  }

  private playChord({ tones, rushes }: Chord, loudness: number): void {
    for (const tone of tones) this.tone({ ...tone, volume: tone.volume * loudness })
    for (const rush of rushes) this.rush({ ...rush, volume: rush.volume * loudness })
  }

  private envelope(seconds: number, volume: number, start: number, rises = false): GainNode | null {
    if (!this.context || !this.master) return null
    const gain = this.context.createGain()
    gain.gain.setValueAtTime(rises ? volume * 0.05 : volume, start)
    // A sudden stop would click.
    if (rises) gain.gain.exponentialRampToValueAtTime(volume, start + seconds - 0.05)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    gain.connect(this.master)
    return gain
  }

  private tone({ type, from, to, seconds, volume, delay = 0, rises }: Tone): void {
    if (!this.context || !this.enabled) return
    const start = this.context.currentTime + delay
    const gain = this.envelope(seconds, volume, start, rises)
    if (!gain) return
    const oscillator = this.context.createOscillator()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, start)
    oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds)
    oscillator.connect(gain)
    oscillator.start(start)
    oscillator.stop(start + seconds)
    if (!rises) return
    this.warnings.add(gain)
    oscillator.addEventListener('ended', () => this.warnings.delete(gain))
  }

  private rush({ filter, from, to, seconds, volume, delay = 0 }: Rush): void {
    if (!this.context || !this.enabled || !this.noise) return
    const start = this.context.currentTime + delay
    const gain = this.envelope(seconds, volume, start)
    if (!gain) return
    const source = this.context.createBufferSource()
    source.buffer = this.noise
    const shape = this.context.createBiquadFilter()
    shape.type = filter
    shape.frequency.setValueAtTime(from, start)
    shape.frequency.exponentialRampToValueAtTime(to, start + seconds)
    source.connect(shape).connect(gain)
    source.start(start, Math.random())
    source.stop(start + seconds)
  }
}
