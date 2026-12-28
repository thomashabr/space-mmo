import { type Body, type Order, type Parcel, raise, unpack } from './raise.ts'

/** Builds a flagship on a thread of its own, because it takes seconds and nobody should notice. */
export const launch = (order: Order): Promise<Body> =>
  new Promise((resolve) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    const deliver = (parcel: Parcel): void => {
      worker.terminate()
      resolve(unpack(parcel))
    }
    worker.addEventListener('message', ({ data }: MessageEvent<Parcel>) => deliver(data))
    // Without a second thread the picture freezes for a moment, but the ship still gets there.
    worker.addEventListener('error', () => deliver(raise(order)))
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- only windows have an origin
    worker.postMessage(order)
  })
