import { useSyncExternalStore } from 'react'

/**
 * How far the playing bag road trip has got: legs before `leg` are driven,
 * and leg `leg` is `t` (0 to 1) of the way along. Null when it isn't playing,
 * so the layer draws the whole route.
 */
export type TripPlay = { leg: number; t: number } | null

let state: TripPlay = null
const listeners = new Set<() => void>()

export function setTripPlay(next: TripPlay) {
  state = next
  for (const l of listeners) l()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export const useTripPlay = () => useSyncExternalStore(subscribe, () => state)
