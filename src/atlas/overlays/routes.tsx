import { useMemo } from 'react'
import { useJson } from '../useJson'
import { bagTripPlay, storeTourPlay } from '../tripPlay'
import type { AtlasOverlay, DrawContext } from '../types'

export type TripStop = { store: string; state: string; bags: string[]; xy: [number, number] }
type Routes = {
  bagTrip: { miles: number; stops: TripStop[]; d: string }
  /** `order`: store numbers in visiting order; the trip ends back at the first. */
  allStores: { miles: number; stores: number; order: string[]; d: string }
}

export const useRoutes = () => useJson<Routes>('atlas-routes.json')

/**
 * The bag trip's path cut into one run of points per leg (stop i to stop
 * i + 1). The path is great-circle points with every stop on it, in order.
 */
export function tripLegs(trip: Routes['bagTrip']): [number, number][][] {
  const pts = [...trip.d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as [number, number])
  const at: number[] = []
  let j = 0
  for (const s of trip.stops) {
    while (j < pts.length - 1 && Math.hypot(pts[j][0] - s.xy[0], pts[j][1] - s.xy[1]) > 0.08) j++
    at.push(j)
  }
  return at.slice(1).map((end, i) => pts.slice(at[i], end + 1))
}

const pathOf = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('')

/** The first `t` (0 to 1) of a run of points, by length. */
function partOf(pts: [number, number][], t: number): [number, number][] {
  if (t >= 1) return pts
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]))
  let left = seg.reduce((a, b) => a + b, 0) * Math.max(0, t)
  const out: [number, number][] = [pts[0]]
  for (let i = 0; i < seg.length; i++) {
    if (left >= seg[i]) {
      out.push(pts[i + 1])
      left -= seg[i]
      continue
    }
    const f = seg[i] ? left / seg[i] : 0
    out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f])
    break
  }
  return out
}

/**
 * A highway on an old road map: an ink edge, a red road, and a dashed cream
 * center stripe. `k` keeps the widths steady on screen.
 */
function RedRoad({ d, k }: { d: string; k: number }) {
  return (
    <g className="pointer-events-none" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path d={d} stroke="var(--tj-ink)" strokeWidth={4.4 / k} />
      <path d={d} stroke="var(--tj-red)" strokeWidth={3 / k} />
      <path d={d} stroke="#fbf5e6" strokeWidth={0.7 / k} strokeDasharray={`${3 / k} ${3 / k}`} />
    </g>
  )
}

/** Road widths stay the same on screen at any zoom, growing a touch when zoomed so it reads as a road up close. */
const roadK = (scale: number, zoom: number) => (scale * zoom) / Math.pow(zoom, 0.25)

function BagTrip({ data, scale, zoom, inset }: DrawContext) {
  const r = useRoutes()
  const play = bagTripPlay.use()
  const legs = useMemo(() => (r ? tripLegs(r.bagTrip) : []), [r])
  if (!r) return null
  const k = scale * zoom
  const stops = r.bagTrip.stops
  // While the trip plays, only the driven legs are drawn as road; the rest is a faint pencil line.
  let driven = r.bagTrip.d
  if (play) {
    const pts = legs.slice(0, play.leg).flatMap((leg, i) => (i ? leg.slice(1) : leg))
    if (play.leg < legs.length) pts.push(...partOf(legs[play.leg], play.t).slice(play.leg ? 1 : 0))
    driven = pts.length > 1 ? pathOf(pts) : ''
  }
  const reached = play ? play.leg + (play.t >= 1 ? 1 : 0) : stops.length
  return (
    <g>
      {play && (
        <path
          d={r.bagTrip.d}
          fill="none"
          stroke="var(--tj-ink)"
          strokeOpacity={0.35}
          strokeWidth={1 / k}
          strokeDasharray={`${3 / k} ${3 / k}`}
          className="pointer-events-none"
        />
      )}
      {driven && <RedRoad d={driven} k={roadK(scale, zoom)} />}
      {stops.map((s, i) => {
        const st = data.stores.get(s.store)
        const end = i === 0 || i === stops.length - 1
        const rr = (end ? 6 : 4.6) / k
        return (
          <g key={s.store} opacity={i <= reached ? 1 : 0.45}>
            <title>{`Stop ${i + 1}: ${st ? `${st.name}, ${st.state}` : s.state} (${s.bags.map((b) => data.byId.get(b)?.name ?? b).join(', ')} bag)`}</title>
            <circle cx={s.xy[0]} cy={s.xy[1]} r={rr} fill={end ? 'var(--tj-red)' : '#fbf5e6'} stroke="var(--tj-ink)" strokeWidth={1.4 / k} />
            {!inset && (
              <text x={s.xy[0]} y={s.xy[1]} dy="0.35em" textAnchor="middle" fill={end ? '#fbf5e6' : 'var(--tj-ink)'} className="pointer-events-none font-[var(--tj-body)]" style={{ fontSize: 5.6 / k, fontWeight: 700 }}>
                {i + 1}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}

/** The every-store tour's stops on the map, in visiting order, from the stores' exact spots. */
export function useStoreTourPoints(data: DrawContext['data'] | null) {
  const r = useRoutes()
  return useMemo(() => {
    if (!data) return { order: [] as string[], points: [] as [number, number][] }
    const order = r?.allStores.order?.filter((n) => data.storePoints[n]) ?? []
    return { order, points: order.map((n) => data.storePoints[n]) }
  }, [r, data])
}

function AllStores({ data, scale, zoom }: DrawContext) {
  const r = useRoutes()
  const play = storeTourPlay.use()
  const { points } = useStoreTourPoints(data)
  if (!r) return null
  // A cream under-stroke with a dashed ink line on top, thin, since it threads hundreds of stores.
  const k = scale * zoom
  if (!play || points.length < 2) {
    const d = r.allStores.d
    return (
      <g className="pointer-events-none" fill="none" strokeLinejoin="round">
        <path d={d} stroke="#fbf5e6" strokeWidth={2.2 / k} />
        <path d={d} stroke="var(--tj-ink)" strokeWidth={1.1 / k} strokeDasharray={`${3.5 / k} ${2 / k}`} />
      </g>
    )
  }
  // While the tour plays: the whole loop as a faint pencil line, the legs
  // driven so far in full, and the leg under way growing to a red head.
  const driven = points.slice(0, Math.min(points.length, play.leg + 1))
  let head: [number, number] | null = null
  if (play.leg + 1 < points.length && play.t > 0) {
    const [a, b] = [points[play.leg], points[play.leg + 1]]
    head = [a[0] + (b[0] - a[0]) * play.t, a[1] + (b[1] - a[1]) * play.t]
    driven.push(head)
  }
  const kk = roadK(scale, zoom)
  return (
    <g className="pointer-events-none" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path
        d={`${pathOf(points)}Z`}
        stroke="var(--tj-ink)"
        strokeOpacity={0.28}
        strokeWidth={0.8 / k}
        strokeDasharray={`${2.5 / k} ${2.5 / k}`}
      />
      {driven.length > 1 && (
        <>
          <path d={pathOf(driven)} stroke="#fbf5e6" strokeWidth={3 / kk} />
          <path d={pathOf(driven)} stroke="var(--tj-ink)" strokeWidth={1.5 / kk} strokeDasharray={`${3.5 / kk} ${2 / kk}`} />
        </>
      )}
      {head && <circle cx={head[0]} cy={head[1]} r={2.4 / k} fill="var(--tj-red)" stroke="#fbf5e6" strokeWidth={0.8 / k} />}
    </g>
  )
}

function TripLegend() {
  const r = useRoutes()
  if (!r) return null
  const s = r.bagTrip.stops
  return (
    <li className="normal-case tracking-normal font-normal italic">
      One stop for each of the {s.reduce((n, t) => n + t.bags.length, 0)} bags you can still buy, in the shortest order found:{' '}
      {r.bagTrip.miles.toLocaleString('en-US')} miles as the crow flies, {s[0].state} to {s[s.length - 1].state}. California’s two bags take two stops,
      north and south; city bags stop in their city. Driving is longer.
    </li>
  )
}

function TourLegend() {
  const r = useRoutes()
  if (!r) return null
  return (
    <li className="normal-case tracking-normal font-normal italic">
      A round trip through all {r.allStores.stores} stores: {r.allStores.miles.toLocaleString('en-US')} miles as the crow flies. It’s the traveling-salesman
      problem, solved near-optimally (nearest neighbor, then 2-opt and Or-opt).
    </li>
  )
}

/** O19: the shortest trip that buys every current bag. */
export const bagTripOverlay: AtlasOverlay = {
  id: 'bag-trip',
  label: 'Bag road trip',
  group: 'Geography',
  z: 55,
  icon: (
    <svg aria-hidden width={14} height={10} viewBox="0 0 14 10" className="block shrink-0">
      <path d="M1.5 8 L6 3 L12.5 6" fill="none" stroke="var(--tj-ink)" strokeWidth={3.4} strokeLinejoin="round" />
      <path d="M1.5 8 L6 3 L12.5 6" fill="none" stroke="var(--tj-red)" strokeWidth={2.2} strokeLinejoin="round" />
      <circle cx={1.8} cy={7.8} r={1.6} fill="var(--tj-red)" stroke="var(--tj-ink)" strokeWidth={0.7} />
    </svg>
  ),
  Draw: BagTrip,
  legend: () => <TripLegend />,
}

/** O19: a near-shortest round trip through every store. */
export const allStoresTourOverlay: AtlasOverlay = {
  id: 'store-tour',
  label: 'Every-store tour',
  group: 'Geography',
  z: 25,
  icon: (
    <svg aria-hidden width={14} height={10} viewBox="0 0 14 10" className="block shrink-0">
      <path d="M1 5 L4 2 L7 7 L10 3 L13 6" fill="none" stroke="#fbf5e6" strokeWidth={2.6} strokeLinejoin="round" />
      <path d="M1 5 L4 2 L7 7 L10 3 L13 6" fill="none" stroke="var(--tj-ink)" strokeWidth={1.3} strokeDasharray="2.5 1.5" strokeLinejoin="round" />
    </svg>
  ),
  Draw: AllStores,
  legend: () => <TourLegend />,
}
