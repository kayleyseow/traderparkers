import { useGeo } from './useGeo'
import { hotspotSummary } from './overlays/hotspots'
import type { AtlasData } from './types'


/** T10: the clustering numbers behind the store layers, for the curious. */
export default function StatsPanel({ data }: { data: AtlasData }) {
  return (
    <section aria-label="By the numbers" className="border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] p-4">
      <h3 className="text-[var(--tj-red)] text-xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
        By the numbers
      </h3>
      <Numbers data={data} />
    </section>
  )
}

function Numbers({ data }: { data: AtlasData }) {
  const geo = useGeo()
  if (!geo) return <p className="mt-2 font-[var(--tj-body)] italic text-xs opacity-70">Counting…</p>
  const s = geo.stats
  const hot = hotspotSummary(data)
  const lonely = data.stores.get(s.loneliest.store)
  const verdict = s.ratio < 0.5 ? 'strongly clustered' : s.ratio < 0.9 ? 'clustered' : s.ratio <= 1.1 ? 'about random' : 'evenly spread'
  return (
    <div className="mt-2 font-[var(--tj-body)] text-[0.8rem] leading-snug space-y-2">
      <p>
        Stores are <strong>{verdict}</strong>: the average store is {s.meanNearestMi} miles from its nearest neighbor, against {s.expectedMi} if the same{' '}
        {s.stores} were scattered at random over the lower 48.
      </p>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-[0.75rem]">
        <dt className="opacity-75">Nearest-neighbor ratio</dt>
        <dd className="text-right tabular-nums">{s.ratio.toFixed(2)}</dd>
        <dt className="opacity-75">z-score</dt>
        <dd className="text-right tabular-nums">{s.z}</dd>
        <dt className="opacity-75">Median gap to next store</dt>
        <dd className="text-right tabular-nums">{s.medianNearestMi} mi</dd>
        <dt className="opacity-75">Hot-spot hexagons (99%)</dt>
        <dd className="text-right tabular-nums">
          {hot.hot99} of {hot.total}
        </dd>
      </dl>
      {lonely && (
        <p className="text-[0.75rem]">
          Loneliest store: <strong>{lonely.name}</strong>, {lonely.state}, {s.loneliest.miles} miles from the next one.
        </p>
      )}
      <RipleyChart points={s.ripley} />
      <p className="text-[0.7rem] italic opacity-70">
        A ratio under 1 means clustered (Clark-Evans test). The curve is Ripley’s L(d) − d: above zero, stores bunch together at that distance; it peaks
        around 50–100 miles, the size of a metro area. No edge correction, so the far end dips.
      </p>
    </div>
  )
}

function RipleyChart({ points }: { points: [number, number][] }) {
  const W = 220
  const H = 80
  const pad = { l: 26, r: 6, t: 6, b: 18 }
  const xs = points.map(([d]) => Math.log10(d))
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const ys = points.map(([, v]) => v)
  const yMax = Math.max(...ys, 0)
  const yMin = Math.min(...ys, 0)
  const sx = (d: number) => pad.l + ((Math.log10(d) - x0) / (x1 - x0)) * (W - pad.l - pad.r)
  const sy = (v: number) => pad.t + ((yMax - v) / (yMax - yMin || 1)) * (H - pad.t - pad.b)
  const line = points.map(([d, v], i) => `${i ? 'L' : 'M'}${sx(d).toFixed(1)},${sy(v).toFixed(1)}`).join('')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-sm h-auto" role="img" aria-label={`Clustering by distance: ${points.map(([d, v]) => `${d} miles, ${v}`).join('; ')}`}>
      <line x1={pad.l} x2={W - pad.r} y1={sy(0)} y2={sy(0)} stroke="var(--tj-ink)" strokeOpacity={0.4} strokeDasharray="2 2" />
      <path d={line} fill="none" stroke="var(--tj-red)" strokeWidth={1.6} />
      {points.map(([d, v]) => (
        <circle key={d} cx={sx(d)} cy={sy(v)} r={1.8} fill="var(--tj-red)" />
      ))}
      {[5, 50, 500].map((d) => (
        <text key={d} x={sx(d)} y={H - 4} textAnchor={d === 500 ? 'end' : d === 5 ? 'start' : 'middle'} fontSize={8} fill="var(--tj-ink)" opacity={0.7}>
          {d} mi
        </text>
      ))}
      <text x={pad.l - 4} y={sy(yMax) + 3} textAnchor="end" fontSize={8} fill="var(--tj-ink)" opacity={0.7}>
        {yMax}
      </text>
      <text x={pad.l - 4} y={sy(0) + 3} textAnchor="end" fontSize={8} fill="var(--tj-ink)" opacity={0.7}>
        0
      </text>
    </svg>
  )
}
