/** Returns true once there is nothing left to do. */
type Errand = () => boolean

/** Work that is spread over the frames to come, a little in each of them, so that the picture never stops. */
export class Errands {
  private readonly waiting: Errand[] = []

  add(errand: Errand): void {
    this.waiting.push(errand)
  }

  /** Call once per frame. */
  work(): void {
    if (this.waiting[0]?.()) this.waiting.shift()
  }
}
