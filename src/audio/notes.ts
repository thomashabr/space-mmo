/** A pitch that slides from one frequency to another and fades away. */
export interface Tone {
  type: OscillatorType
  from: number
  to: number
  seconds: number
  volume: number
  delay?: number
  /** Gets louder until it stops, instead of fading away. */
  rises?: boolean
}

/** Noise, with a filter that moves from one frequency to another. */
export interface Rush {
  filter: BiquadFilterType
  from: number
  to: number
  seconds: number
  volume: number
  delay?: number
}

/** Everything that sounds together. */
export interface Chord {
  tones: Tone[]
  rushes: Rush[]
}
