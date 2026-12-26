import { useSyncExternalStore } from 'react'

/**
 * How far a playing trip has got: legs before `leg` are driven, and leg `leg`
 * is `t` (0 to 1) of the way along. Null when it isn't playing, so the layer
 * draws the whole route.
 */
export type TripPlay = { leg: number; t: number } | null

/** A tiny external store for one trip's progress, read by its map layer every frame. */
export type PlayStore = { set: (next: TripPlay) => void; use: () => TripPlay }

function playStore(): PlayStore {
  let state: TripPlay = null
  const listeners = new Set<() => void>()
  const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }
  return {
    set: (next) => {
      state = next
      for (const l of listeners) l()
    },
    use: () => useSyncExternalStore(subscribe, () => state),
  }
}

/** The bag road trip's progress. */
export const bagTripPlay = playStore()
/** The every-store tour's progress. */
export const storeTourPlay = playStore()
