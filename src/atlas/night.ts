import { useSyncExternalStore } from 'react'

/** Night mode's clock: null = live (now); otherwise a simulated moment, with play. */
let at: number | null = null
let playing = false
let snap: { at: number | null; playing: boolean } = { at, playing }
const listeners = new Set<() => void>()
const emit = () => {
  snap = { at, playing }
  listeners.forEach((l) => l())
}
export const nightClock = {
  get: () => snap,
  set(t: number | null) {
    at = t
    emit()
  },
  play(p: boolean) {
    playing = p
    emit()
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}
export const useNightClock = () => useSyncExternalStore(nightClock.subscribe, nightClock.get)
