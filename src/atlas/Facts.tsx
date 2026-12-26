import { useMemo, useState } from 'react'
import { Cite, type SourceKey } from './sources'
import { useGeo } from './useGeo'
import { useJson } from './useJson'
import { milesBetween } from '../map/projection'
import { andList, clock, useAtlasStats } from './atlasStats'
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
/** Which sources a fact rests on, by what it's about (first match wins). */
const FACT_SOURCES: [RegExp, SourceKey[]][] = [
  [/sun rises/, ['usno', 'locator']],
  [/Highest store|Lowest store/, ['usgs', 'locator']],
  [/biggest city/, ['cities', 'census', 'locator']],
  [/million Americans|best-served state/, ['census', 'locator']],
  [/Interstate/, ['naturalearth', 'locator']],
  [/Pacific time/, ['locator', 'bts']],
  [/middle of all the bag states/, ['encyclopedia', 'usatlas']],
  [/farthest from any|longest link|center of gravity/, ['locator', 'usatlas']],
]
const citesFor = (text: string): SourceKey[] => FACT_SOURCES.find(([re]) => re.test(text))?.[1] ?? ['locator']

export default function Facts({ data, apiRef, onLayer }: { data: AtlasData; apiRef: React.RefObject<AtlasApi | null>; onLayer?: (id: string) => void }) {
  const geo = useGeo()
  const coords = useJson<Record<string, [number, number]>>('store-coords.json')
  const elevations = useJson<Record<string, number>>('store-elevations.json')
  const stats = useAtlasStats()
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
    // From the By the numbers analysis (scripts/build-atlas-stats.mjs).
    if (stats) {
      const regionName = (code: string | null) => data.map.regions.find((r) => r.id === code)?.name
      const far = stats.cities.far[0]
      const farStore = far && store(far.store)
      if (far && farStore)
        out.push({
          text: `${far.city}, ${far.state} (about ${(far.pop * 1000).toLocaleString('en-US')} people) is the biggest city in the lower 48 with no Trader Joe’s within 25 miles: the nearest is ${farStore.name}, ${farStore.state}, ${far.miles} miles away.`,
          at: far.xy,
          zoom: 3,
          layer: 'contours',
        })
      const isWine = (n: string) => /wine shop/i.test(store(n)?.name ?? '')
      const pair = stats.nearest.twins.find(([a, b]) => !isWine(a) && !isWine(b))
      const [a, b] = pair ? [store(pair[0]), store(pair[1])] : []
      if (pair && a && b) {
        const street = (a.streetAddress ?? '').replace(/^[\d-]+\s+/, '')
        out.push({
          text: `${a.city}, ${a.state} has two Trader Joe’s on the same street, ${street}: “${a.name}” and “${b.name}”.`,
          at: pt(pair[1]),
          zoom: 64,
          store: pair[1],
        })
      }
      if (stats.hours.allCloseAt)
        out.push({
          text: `Every Trader Joe’s with posted hours closes at ${clock(stats.hours.allCloseAt)}, every day of the week. Only the opening time varies: ${andList(
            stats.hours.opens.filter(([, n]) => n > 50).map(([t]) => clock(t)),
          ).replace(' and ', ' or ')}.`,
        })
      const wine = stats.hours.different.filter((d) => /wine/i.test(d.name))
      if (wine.length && store(wine[0].store))
        out.push({
          text: `The ${andList(wine.map((w) => w.name.replace(/ Wine Shop$/, '')))} wine shops in ${regionName(wine[0].state) ?? wine[0].state} open at ${clock(wine[0].sunday[0])} on Sundays: the only Trader Joe’s whose hours change during the week.`,
          at: pt(wine[0].store),
          zoom: 8,
          store: wine[0].store,
        })
      const road = store(stats.interstates.farthest.store)
      if (road)
        out.push({
          text: `${road.name}, ${road.state} is the store farthest from an Interstate, about ${stats.interstates.farthest.miles} miles from the nearest one.`,
          at: pt(stats.interstates.farthest.store),
          zoom: 8,
          store: stats.interstates.farthest.store,
          layer: 'interstates',
        })
      const zones = Object.fromEntries(stats.zones)
      if (zones.Pacific > zones.Eastern)
        out.push({ text: `More Trader Joe’s run on Pacific time (${zones.Pacific}) than on Eastern (${zones.Eastern}).` })
      // From the Census 2020 tract populations and the network joining every store.
      const near = stats.people
      out.push({
        text: `${(near.within['10'] / 1e6).toFixed(1)} million Americans, ${Math.round(near.share['10'])}% of everyone, live within 10 miles of a Trader Joe’s.`,
        at: [487.5, 305],
        zoom: 1,
        layer: 'contours',
      })
      const [bestCode, bestShare] = near.best[0]
      const bestState = data.map.regions.find((r) => r.id === bestCode)
      if (bestState && near.best[1])
        out.push({
          text: `The best-served state is ${bestState.name}: ${Math.round(bestShare)}% of its people live within 10 miles of a Trader Joe’s, more than ${regionName(near.best[1][0])} (${Math.round(near.best[1][1])}%).`,
          at: bestState.centroid,
          zoom: 2.5,
          layer: 'territories',
        })
      const [ga, gb, gMiles] = stats.nerds.mst.longest[0]
      const sa = store(ga)
      const sb = store(gb)
      const pa = pt(ga)
      const pb = pt(gb)
      if (sa && sb && pa && pb)
        out.push({
          text: `The longest link in the shortest network joining every store runs ${gMiles} miles from ${sa.city}, ${sa.state} to ${sb.city}, ${sb.state}: the gap between the Trader Joe’s East and West.`,
          at: [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2],
          zoom: 2.5,
          layer: 'territories',
        })
      const c = stats.spread.center
      out.push({
        text: `The center of gravity of all ${stats.stores} stores is in ${regionName(c.state) ?? 'the middle of the country'}, about ${c.miles} miles ${c.direction} of ${c.city}.`,
        at: c.xy,
        zoom: 3,
        layer: 'center',
      })
    }
    return out
  }, [data, geo, coords, elevations, stats])

  if (!facts.length) return null
  const fact = facts[i % facts.length]
  const step = (d: number) => setI((n) => (n + d + facts.length) % facts.length)
  return (
    <section aria-label="Did you know" className="border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] px-4 py-4 sm:px-6 text-center">
      <h3 className="text-[var(--tj-red)] text-2xl sm:text-[1.7rem] leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
        Did you know?
      </h3>
      {/* Tall enough for a three-line fact, so the controls don't hop as facts change. */}
      <p className="mt-2.5 mx-auto max-w-2xl min-h-[4.2em] flex items-center justify-center font-[var(--tj-body)] text-[1.05rem] sm:text-[1.15rem] leading-snug text-balance" aria-live="polite">
        {fact.text}
        <Cite to={citesFor(fact.text)} />
      </p>
      <div className="mt-2 flex items-center justify-center gap-4">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Previous fact" onClick={() => step(-1)} className="h-7 w-7 text-lg leading-none hover:text-[var(--tj-red)]">
            ‹
          </button>
          <span className={`${SMALL_CAPS} tabular-nums opacity-60`}>
            {(i % facts.length) + 1}/{facts.length}
          </span>
          <button type="button" aria-label="Next fact" onClick={() => step(1)} className="h-7 w-7 text-lg leading-none hover:text-[var(--tj-red)]">
            ›
          </button>
        </div>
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
          className={`${SMALL_CAPS} underline underline-offset-4 hover:text-[var(--tj-red)]`}
        >
          Show me
        </button>
      )}
      </div>
    </section>
  )
}

