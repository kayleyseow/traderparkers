import { useEffect, useState } from 'react'
import type { EncyclopediaBag, Store } from '../types'
import type { MapData } from '../map/geometry'
import type { AtlasData } from './types'
import { toMap } from '../map/projection'

const BASE = import.meta.env.BASE_URL

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(`${BASE}data/${path}`, { cache: 'no-cache' })
  if (!r.ok) throw new Error(`${path}: ${r.status}`)
  return r.json() as Promise<T>
}

/** Loads the state shapes, bags and stores the atlas draws from. */
export function useAtlasData(): { data: AtlasData | null; error: boolean } {
  const [data, setData] = useState<AtlasData | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let live = true
    Promise.all([
      getJson<MapData>('us-map.json'),
      getJson<EncyclopediaBag[]>('encyclopedia.json'),
      getJson<Store[]>('stores.json'),
      getJson<Record<string, [number, number]>>('store-points.json'),
      getJson<Record<string, string>>('bag-colors.json').catch(() => ({})),
      getJson<Record<string, [number, number]>>('store-coords.json').catch(() => null),
    ])
      .then(([map, entries, storeList, roundedPoints, bagColors, coords]) => {
        if (!live) return
        // Project stores from their exact coordinates: the shared store-points
        // file is rounded to 0.1 map units (~0.3 mi), which shows as a grid
        // when the atlas zooms right in. Fall back to it if coords are missing.
        const storePoints: Record<string, [number, number]> = { ...roundedPoints }
        if (coords)
          for (const [n, ll] of Object.entries(coords)) {
            const p = toMap(ll)
            if (p) storePoints[n] = [p[0], p[1]]
          }
        const byId = new Map(entries.map((b) => [b.id, b]))
        const bagsByRegion = new Map<string, EncyclopediaBag[]>()
        for (const entry of entries) {
          if (entry.type !== 'state' || !entry.stateCode) continue
          const list = bagsByRegion.get(entry.stateCode) ?? []
          list.push(entry)
          bagsByRegion.set(entry.stateCode, list)
        }
        const stores = new Map(storeList.map((st) => [String(st.storeNumber), st]))
        const storesByRegion = new Map<string, string[]>()
        for (const [n, st] of stores) {
          const list = storesByRegion.get(st.state) ?? []
          list.push(n)
          storesByRegion.set(st.state, list)
        }
        setData({ map, byId, bagsByRegion, stores, storePoints, storesByRegion, bagColors })
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [])
  return { data, error }
}
