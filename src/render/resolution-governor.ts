const STEPS = [1, 0.85, 0.72, 0.6]
const WINDOW = 80
/** Slower than about 50 frames per second is worth trading some sharpness for. */
const SLOW_FRAME_MS = 20

/**
 * Lowers the resolution on devices that cannot keep up. If that brings no
 * improvement, the graphics card was not the problem and sharpness returns.
 */
export class ResolutionGovernor {
  private readonly samples: number[] = []
  private step = 0
  private before = 0
  private settled = false

  /** Takes the length of the last frame and returns the scale to render at. */
  next(frameMs: number): number {
    if (this.settled) return STEPS[this.step]
    this.samples.push(frameMs)
    if (this.samples.length < WINDOW) return STEPS[this.step]

    const median = this.samples.toSorted((a, b) => a - b)[WINDOW / 2]
    this.samples.length = 0
    if (this.before > 0 && median > this.before * 0.92) {
      this.step -= 1
      this.settled = true
    } else if (median > SLOW_FRAME_MS && this.step < STEPS.length - 1) {
      this.step += 1
      this.before = median
    } else {
      this.before = 0
      this.settled = this.step === STEPS.length - 1
    }
    return STEPS[this.step]
  }
}
