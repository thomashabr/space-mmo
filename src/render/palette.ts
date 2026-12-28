import { Color } from 'three'

/** One rule for the whole game: cool light is ours, hot light wants to kill us. */
export const LIGHT = {
  friend: new Color('#8fd0ff'),
  patrol: new Color('#d6ebff'),
  foe: new Color('#ff3d1f'),
  foeTrail: new Color('#ff4a22'),
  missile: new Color('#ffe9c4'),
}
