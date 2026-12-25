import { useSyncExternalStore } from 'react'

/**
 * The release-year view's timeline: the year it shows up to (null = all
 * years) and whether it's playing. Kept outside React state so the view's
 * fill function and its legend controls share it.
 */
let year: number | null = null
let playing = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
let snapshot: { year: number | null; playing: boolean } = { year, playing }

export const timeline = {
  get: () => snapshot,
  setYear(y: number | null) {
    year = y
    snapshot = { year, playing }
    emit()
  },
  setPlaying(p: boolean) {
    playing = p
    snapshot = { year, playing }
    emit()
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}

export function useTimeline() {
  return useSyncExternalStore(timeline.subscribe, timeline.get)
}
