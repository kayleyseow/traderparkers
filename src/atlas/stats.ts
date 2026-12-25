import type { AtlasData } from './types'

export const storeCount = (id: string, d: AtlasData) => d.storesByRegion.get(id)?.length ?? 0
export const bagCount = (id: string, d: AtlasData) => d.bagsByRegion.get(id)?.length ?? 0
export const regionName = (id: string, d: AtlasData) => d.map.regions.find((r) => r.id === id)?.name ?? id
export const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`

/** "A, B and C" */
export function listNames(names: string[]) {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** States that have Trader Joe's stores but no state or city bag yet. */
export function waitingStates(d: AtlasData) {
  return d.map.regions.filter((r) => storeCount(r.id, d) > 0 && bagCount(r.id, d) === 0)
}

/** Index of the first bin whose upper bound holds n (bins are inclusive upper bounds). */
export function binOf(n: number, uppers: number[]) {
  const i = uppers.findIndex((u) => n <= u)
  return i === -1 ? uppers.length : i
}
