import { useMemo, useState } from 'react'
import { useGeo } from './useGeo'
import { useJson } from './useJson'
import { milesBetween } from '../map/projection'
import type { AtlasApi, AtlasData } from './types'

const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold'

// `store`: the fact is about a store, so Show me opens its card (and pin) too.
/** `layer`: a map layer Show me switches on, so what the fact is about is drawn. */
type Fact = { text: string; at?: [number, number]; zoom?: number; store?: string; layer?: string }

const rad = Math.PI / 180

/** Minutes after midnight UTC that the sun rises at a spot on a date (NOAA's sunrise equation). */
export function sunriseUtcMinutes(lat: number, lng: number, date: Date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0)
  const n = Math.floor((date.getTime() - start) / 86400000)
  const lngHour = lng / 15
  const t = n + (6 - lngHour) / 24
  const M = 0.9856 * t - 3.289
  let L = M + 1.916 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 282.634
  L = ((L % 360) + 360) % 360
  let RA = Math.atan(0.91764 * Math.tan(L * rad)) / rad
  RA = ((RA % 360) + 360) % 360
  RA = (RA + Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90) / 15
  const sinDec = 0.39782 * Math.sin(L * rad)
  const cosDec = Math.cos(Math.asin(sinDec))
  const cosH = (Math.cos(90.833 * rad) - sinDec * Math.sin(lat * rad)) / (cosDec * Math.cos(lat * rad))
  if (cosH > 1 || cosH < -1) return null
  const H = (360 - Math.acos(cosH) / rad) / 15
  const T = H + RA - 0.06571 * t - 6.622
  return ((((T - lngHour) % 24) + 24) % 24) * 60
}

/** T12: a rotating line of odd facts, each with a button that flies the map there. */
export default function Facts({ data, apiRef, onLayer }: { data: AtlasData; apiRef: React.RefObject<AtlasApi | null>; onLayer?: (id: string) => void }) {
  const geo = useGeo()
  const coords = useJson<Record<string, [number, number]>>('store-coords.json')
  const elevations = useJson<Record<string, number>>('store-elevations.json')
  const [i, setI] = useState(0)

  const facts = useMemo(() => {
    const out: Fact[] = []
    const store = (n: string) => data.stores.get(n)
    const pt = (n: string) => data.storePoints[n]
    if (geo) {
      const f = geo.farthest
      const st = store(f.store)
      out.push({
        text: `The spot in the lower 48 farthest from any Trader Joe’s is in north-east ${f.state === 'MT' ? 'Montana' : f.state ?? 'the country'}, ${f.miles} miles from ${st ? `${st.name}, ${st.state}` : 'the nearest store'}.`,
        at: [f.x, f.y],
        zoom: 4,
        layer: 'farthest',
      })
      const lone = store(geo.stats.loneliest.store)
      if (lone) out.push({ text: `Loneliest store: ${lone.name}, ${lone.state}, ${geo.stats.loneliest.miles} miles from the next Trader Joe’s.`, at: pt(geo.stats.loneliest.store), zoom: 3, store: geo.stats.loneliest.store })
    }
    if (elevations) {
      const ranked = Object.entries(elevations).sort((a, b) => b[1] - a[1])
      const [hiN, hiFt] = ranked[0]
      const [loN, loFt] = ranked[ranked.length - 1]
      const hi = store(hiN)
      const lo = store(loN)
      if (hi) out.push({ text: `Highest store: ${hi.name}, ${hi.state}, at ${hiFt.toLocaleString('en-US')} feet above sea level.`, at: pt(hiN), zoom: 4, store: hiN })
      if (lo) out.push({ text: `Lowest store: ${lo.name}, ${lo.state}, at ${loFt.toLocaleString('en-US')} feet${loFt < 0 ? ' (below sea level)' : ''}.`, at: pt(loN), zoom: 4, store: loN })
    }
    if (coords) {
      const now = new Date()
      let first: { n: string; m: number } | null = null
      for (const [n, [lng, lat]] of Object.entries(coords)) {
        const m = sunriseUtcMinutes(lat, lng, now)
        if (m !== null && (!first || m < first.m)) first = { n, m }
      }
      const st = first && store(first.n)
      if (first && st) {
        const when = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, first.m))
        out.push({
          text: `Today the sun rises first on ${st.name}, ${st.state}, at ${when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} your time.`,
          at: pt(first.n),
          zoom: 3,
          store: first.n,
        })
      }
      // Busiest corner: the store with the most other stores within 10 miles.
      const list = Object.entries(coords)
      let best = { n: '', c: 0 }
      for (const [n, a] of list) {
        let c = 0
        for (const [m, b] of list) if (m !== n && milesBetween(a, b) <= 10) c++
        if (c > best.c) best = { n, c }
      }
      const busy = store(best.n)
      if (busy) out.push({ text: `Busiest corner: ${best.c} other Trader Joe’s are within 10 miles of ${busy.name}, ${busy.state}.`, at: pt(best.n), zoom: 5, store: best.n })
      // The four compass extremes, from the stores' exact coordinates.
      const extreme = (better: (a: [number, number], b: [number, number]) => boolean) =>
        list.reduce((best, cur) => (better(cur[1], best[1]) ? cur : best))
      const place = (n: string) => {
        const st = store(n)
        return st ? `${st.name === st.city ? st.city : `${st.name}, ${st.city}`}, ${st.state}` : `store #${n}`
      }
      const [eN, eLL] = extreme((a, b) => a[0] > b[0])
      const [wN, wLL] = extreme((a, b) => a[0] < b[0])
      const [nN, nLL] = extreme((a, b) => a[1] > b[1])
      const [sN, sLL] = extreme((a, b) => a[1] < b[1])
      out.push({ text: `Easternmost store: ${place(eN)}, at ${Math.abs(eLL[0]).toFixed(2)}° W. (Not Miami: Florida sits about 10° west of Maine.)`, at: pt(eN), zoom: 5, store: eN })
      out.push({ text: `Westernmost store: ${place(wN)}, at ${Math.abs(wLL[0]).toFixed(2)}° W, farther west than any California store.`, at: pt(wN), zoom: 5, store: wN })
      out.push({ text: `Northernmost store: ${place(nN)}, at ${nLL[1].toFixed(2)}° N, about 14 miles south of the Canadian border.`, at: pt(nN), zoom: 5, store: nN })
      out.push({ text: `Southernmost store: ${place(sN)}, at ${sLL[1].toFixed(2)}° N.`, at: pt(sN), zoom: 5, store: sN })
    }
    // Midpoint of the bag states: the average of their centers, as a lat/long spot.
    const centers = data.map.regions.filter((r) => (data.bagsByRegion.get(r.id)?.length ?? 0) > 0 && r.id !== 'AK' && r.id !== 'HI').map((r) => r.centroid)
    if (centers.length) {
      const mx = centers.reduce((a, c) => a + c[0], 0) / centers.length
      const my = centers.reduce((a, c) => a + c[1], 0) / centers.length
      const ctx = document.createElement('canvas').getContext('2d')
      const state = ctx && data.map.regions.find((r) => ctx.isPointInPath(new Path2D(r.d), mx, my))
      out.push({ text: `The middle of all the bag states is in ${state?.name ?? 'the heartland'}.`, at: [mx, my], zoom: 2.5 })
    }
    return out
  }, [data, geo, coords, elevations])

  if (!facts.length) return null
  const fact = facts[i % facts.length]
  const step = (d: number) => setI((n) => (n + d + facts.length) % facts.length)
  return (
    <section aria-label="Did you know" className="border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[var(--tj-red)] text-xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
          Did you know?
        </h3>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Previous fact" onClick={() => step(-1)} className="h-5 w-5 leading-none hover:text-[var(--tj-red)]">
            ‹
          </button>
          <span className={`${SMALL_CAPS} tabular-nums opacity-60`}>
            {(i % facts.length) + 1}/{facts.length}
          </span>
          <button type="button" aria-label="Next fact" onClick={() => step(1)} className="h-5 w-5 leading-none hover:text-[var(--tj-red)]">
            ›
          </button>
        </div>
      </div>
      <p className="mt-2 font-[var(--tj-body)] text-[0.9rem] leading-snug" aria-live="polite">
        {fact.text}
      </p>
      {fact.at && (
        <button
          type="button"
          onClick={() => {
            if (!fact.at) return
            const api = apiRef.current
            if (fact.layer) onLayer?.(fact.layer)
            // A store fact zooms in close enough to see the store, then opens its card,
            // which drops the red pin on it.
            api?.flyTo(fact.at[0], fact.at[1], fact.store ? Math.max(fact.zoom ?? 3, 8) : (fact.zoom ?? 3))
            if (fact.store) api?.openStore(fact.store, 1050)
            // Bring the map into view (the facts sit under it).
            document.querySelector('svg[aria-label^="Map of US"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }}
          className={`mt-1.5 ${SMALL_CAPS} underline underline-offset-4 hover:text-[var(--tj-red)]`}
        >
          Show me
        </button>
      )}
    </section>
  )
}

