import { buffersOf, type Order, raise } from './raise.ts'

// The other end of `slipway.ts`: takes one order, sends the hull back and is done.

self.addEventListener('message', ({ data }: MessageEvent<Order>) => {
  const parcel = raise(data)
  self.postMessage(parcel, { transfer: buffersOf(parcel) as ArrayBuffer[] })
})
