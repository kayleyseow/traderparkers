import { useEffect, useState } from 'react'

const BASE = import.meta.env.BASE_URL

/** Precomputed geography (scripts/build-atlas-geo.mjs), in map units. */
export type AtlasGeo = {
  levels: number[]
  farMiles: number
  contours: { miles: number; d: string; labels: [number, number, number][] }[]
  far: string
  territories: Record<string, string>
  farthest: { x: number; y: number; lng: number; lat: number; miles: number; store: string; state: string | null; circle: string }
  stats: {
    stores: number
    meanNearestMi: number
    expectedMi: number
    ratio: number
    z: number
    medianNearestMi: number
    loneliest: { store: string; miles: number }
    ripley: [number, number][]
  }
}

let cache: AtlasGeo | null = null
let pending: Promise<AtlasGeo> | null = null

/** Loads atlas-geo.json the first time a layer needs it; shared after that. */
export function useGeo(): AtlasGeo | null {
  const [geo, setGeo] = useState(cache)
  useEffect(() => {
    if (cache) return
    pending ??= fetch(`${BASE}data/atlas-geo.json`).then((r) => r.json() as Promise<AtlasGeo>)
    let live = true
    pending.then((g) => {
      cache = g
      if (live) setGeo(g)
    })
    return () => {
      live = false
    }
  }, [])
  return geo
}
