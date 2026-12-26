import { useJson } from '../useJson'
import type { AtlasOverlay, DrawContext } from '../types'

type Routes = {
  bagTrip: { miles: number; stops: { store: string; state: string; bags: string[]; xy: [number, number] }[]; d: string }
  allStores: { miles: number; stores: number; d: string }
}

const useRoutes = () => useJson<Routes>('atlas-routes.json')

function BagTrip({ data, scale, zoom, inset }: DrawContext) {
  const r = useRoutes()
  if (!r) return null
  const k = scale * zoom
  const stops = r.bagTrip.stops
  return (
    <g>
      <path d={r.bagTrip.d} fill="none" stroke="#fbf5e6" strokeWidth={3.2 / k} strokeLinejoin="round" className="pointer-events-none" />
      <path d={r.bagTrip.d} fill="none" stroke="var(--tj-ink)" strokeWidth={1.8 / k} strokeDasharray={`${5 / k} ${3 / k}`} strokeLinejoin="round" className="pointer-events-none" />
      {stops.map((s, i) => {
        const st = data.stores.get(s.store)
        const end = i === 0 || i === stops.length - 1
        const rr = (end ? 6 : 4.6) / k
        return (
          <g key={s.store}>
            <title>{`Stop ${i + 1}: ${st ? `${st.name}, ${st.state}` : s.state} (${s.bags.map((b) => data.byId.get(b)?.name ?? b).join(', ')} bag)`}</title>
            <circle cx={s.xy[0]} cy={s.xy[1]} r={rr} fill={end ? 'var(--tj-red)' : '#fbf5e6'} stroke="var(--tj-ink)" strokeWidth={1.2 / k} />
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

function AllStores({ scale, zoom }: DrawContext) {
  const r = useRoutes()
  if (!r) return null
  // Drawn like a highway on an old road map: an ink edge, a red road, and a
  // dashed cream center stripe. Widths stay the same on screen at any zoom
  // (growing a touch when zoomed so it reads as a road up close).
  const k = (scale * zoom) / Math.pow(zoom, 0.25)
  const d = r.allStores.d
  return (
    <g className="pointer-events-none" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path d={d} stroke="var(--tj-ink)" strokeWidth={4.4 / k} />
      <path d={d} stroke="var(--tj-red)" strokeWidth={3 / k} />
      <path d={d} stroke="#fbf5e6" strokeWidth={0.7 / k} strokeDasharray={`${3 / k} ${3 / k}`} />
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
      <path d="M1 8 L6 3 L13 6" fill="none" stroke="var(--tj-ink)" strokeWidth={1.4} strokeDasharray="2.5 1.5" />
      <circle cx={1.5} cy={8} r={1.5} fill="var(--tj-red)" />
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
      <path d="M1 5 L4 2 L7 7 L10 3 L13 6" fill="none" stroke="var(--tj-ink)" strokeWidth={3.4} strokeLinejoin="round" />
      <path d="M1 5 L4 2 L7 7 L10 3 L13 6" fill="none" stroke="var(--tj-red)" strokeWidth={2.2} strokeLinejoin="round" />
    </svg>
  ),
  Draw: AllStores,
  legend: () => <TourLegend />,
}
