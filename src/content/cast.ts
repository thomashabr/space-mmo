// Everybody who is heard over the radio. The faces are pictures in public/faces, each with
// four frames side by side in shades of gray. The radio gives them their color.

export type Face = 'vilma' | 'rusk' | 'ondine' | 'skipper' | 'wing'

export interface Speaker {
  name: string
  role: string
  face: Face
}

/** The dispatcher of the harbor. She has seen everything twice. */
export const VILMA: Speaker = { name: 'Vilma', role: 'Harbor control', face: 'vilma' }

/** She commands the fleet of Vela from the top of the Meridian and has never raised her voice. */
export const ONDINE: Speaker = { name: 'Admiral Ondine', role: 'Vela', face: 'ondine' }

/** He built half of The Hunger himself and has not left it since. */
export const RUSK: Speaker = { name: 'Captain Rusk', role: 'Mara', face: 'rusk' }
