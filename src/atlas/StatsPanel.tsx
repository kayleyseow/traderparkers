import type { ReactNode } from 'react'
import { useGeo } from './useGeo'
import { hotspotSummary } from './overlays/hotspots'
import { andList, clock, useAtlasStats, type AtlasStats } from './atlasStats'
import { Columns, HBars, SHARE_FILLS, ShareBar } from './charts'
import { SMALL_CAPS } from './Disclosure'
import type { AtlasData } from './types'

const fmt = (n: number) => n.toLocaleString('en-US')

/** T10: what the store, hours, elevation and bag data add up to, with the clustering numbers folded away for the curious. */
export default function StatsPanel({ data }: { data: AtlasData }) {
  const stats = useAtlasStats()
  return (
    <section aria-label="By the numbers" className="border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] p-4 md:p-5">
      <h3 className="text-[var(--tj-red)] text-2xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
        By the numbers
      </h3>
      {stats ? <Analysis data={data} s={stats} /> : <p className="mt-2 font-[var(--tj-body)] italic text-xs opacity-70">Counting…</p>}
      {/* The original By the numbers: how clustered the stores are. Shown, not folded away. */}
      <div className="mt-5">
        <Panel title="How clustered are the stores?">
          <Numbers data={data} />
        </Panel>
      </div>
    </section>
  )
}

function Headline({ value, children }: { value: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[var(--tj-red)] text-[2rem] leading-none tabular-nums" style={{ fontFamily: 'var(--tj-label)' }}>
        {value}
      </div>
      <div className={`${SMALL_CAPS} mt-1 leading-snug`}>{children}</div>
    </div>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0 border-t-2 border-[var(--tj-ink)] pt-2">
      <h4 className={`${SMALL_CAPS} text-[var(--tj-red)]`}>{title}</h4>
      <div className="mt-1.5 font-[var(--tj-body)] text-[0.8rem] leading-snug space-y-1.5">{children}</div>
    </div>
  )
}

function Analysis({ data, s }: { data: AtlasData; s: AtlasStats }) {
  const name = (code: string) => (code === 'DC' ? 'DC' : (data.map.regions.find((r) => r.id === code)?.name ?? code))
  const store = (n: string) => data.stores.get(n)
  const pct = (n: number, d: number) => Math.round((n / d) * 100)
  const zones = Object.fromEntries(s.zones)
  const westmost = store(s.spread.west)
  const eastmost = store(s.spread.east)
  const northmost = store(s.spread.north)
  const southmost = store(s.spread.south)
  const roadFar = store(s.interstates.farthest.store)
  const wine = s.hours.different.filter((d) => /wine/i.test(d.name))
  const isWine = (n: string) => /wine shop/i.test(store(n)?.name ?? '')
  const wineTwins = s.nearest.twins.filter(([a, b]) => isWine(a) || isWine(b))
  const otherTwins = s.nearest.twins.filter((t) => !wineTwins.includes(t))
  const bins = (b: AtlasStats['nearest']['bins']) => b.map(([, , c]) => c)
  return (
    <div className="mt-3">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-3">
        <Headline value={fmt(s.stores)}>stores on the map</Headline>
        <Headline value={`${s.states.withStores} + DC`}>states with a Trader Joe’s</Headline>
        <Headline value={s.states.none.length}>
          states with none: <span className="normal-case tracking-normal font-normal">{s.states.none.join(', ')}</span>
        </Headline>
        <Headline value={`${fmt(s.routes.everyStore)} mi`}>to visit every store in one loop</Headline>
        <Headline value={`${fmt(s.routes.bagTrip)} mi`}>road trip to every state bag ({s.routes.bagStops} stops)</Headline>
      </div>

      <div className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        <Panel title="Where the stores are">
          <p>
            California alone has <strong>{s.states.top[0][1]}</strong> stores, {s.states.caShare}% of them: more than the {s.states.caBeatsBottom.states} smallest states
            put together ({s.states.caBeatsBottom.stores}). The top three hold {s.states.top3Share}%.
          </p>
          <HBars
            rows={s.states.top.map(([code, n]) => ({ key: code, label: code, value: n }))}
            label={`Stores in the ten states with the most: ${s.states.top.map(([c, n]) => `${name(c)} ${n}`).join(', ')}`}
          />
          <p className="text-[0.75rem] opacity-80">Just one store: {andList(s.states.singles.map(name))}.</p>
        </Panel>

        <Panel title="How far to the next one">
          <p>
            Half of all stores have another Trader Joe’s within <strong>{s.nearest.median} miles</strong>. {s.nearest.within['2']}% have one within 2 miles, {s.nearest.within['10']}% within 10; {s.nearest.over25} are more than 25 miles from the next.
          </p>
          <Columns
            values={bins(s.nearest.bins)}
            edges={s.nearest.bins.slice(0, -1).map(([, hi]) => String(hi))}
            unit="mi"
            label={`Stores by miles to their nearest neighbor: ${s.nearest.bins.map(([lo, hi, c]) => `${hi === null ? `${lo} or more` : `${lo} to ${hi}`} miles, ${c}`).join('; ')}`}
          />
          <p className="text-[0.75rem] opacity-80">
            {s.nearest.twins.length} pairs stand under a quarter mile apart. {wineTwins.length} are a grocery store with its own wine shop next door (Colorado and
            Kentucky sell wine separately)
            {otherTwins.length > 0 &&
              `; ${andList(
                otherTwins.map(([a]) => {
                  const st = store(a)
                  return st ? `${st.city}, ${st.state} has two on ${(st.streetAddress ?? '').replace(/^[\d-]+\s+/, '')}` : ''
                }),
              )}`}
            .
          </p>
        </Panel>

        <Panel title="Big cities">
          <p>
            <strong>{s.cities.within10}</strong> of the {s.cities.listed} biggest cities and state capitals have a Trader Joe’s within 10 miles. The biggest in the
            lower 48 with none within 25:
          </p>
          <ul className="text-[0.75rem] tabular-nums">
            {s.cities.far.map((c) => (
              <li key={c.city} className="flex justify-between gap-2 border-b border-dotted border-[var(--tj-ink)]/30 py-0.5">
                <span>
                  {c.city}, {c.state} <span className="opacity-60">({fmt(c.pop * 1000)})</span>
                </span>
                <span>{c.miles} mi</span>
              </li>
            ))}
          </ul>
          <p className="text-[0.75rem] opacity-80">
            Most stores in one town: {andList(s.cities.topTowns.slice(0, 3).map(([city, , n]) => `${city} (${n})`))}, counting by the city in each address.
          </p>
        </Panel>

        <Panel title="Opening hours">
          <p>
            {s.hours.allCloseAt ? (
              <>
                Every store closes at <strong>{clock(s.hours.allCloseAt)}</strong>
              </>
            ) : (
              'Stores close at different times'
            )}
            , and {s.hours.sameAllWeek} of {s.hours.listed} keep the same hours all week. {pct(s.hours.open8, s.hours.listed)}% open at 8 am, the rest at 9. The West
            starts earlier:
          </p>
          <HBars
            rows={['Pacific', 'Mountain', 'Central', 'Eastern'].map((z) => ({ key: z, label: z, value: s.hours.open8ByZone[z] }))}
            labelW={46}
            format={(v) => `${v}%`}
            label={`Share of stores opening at 8 am, by time zone: ${Object.entries(s.hours.open8ByZone)
              .map(([z, v]) => `${z} ${v}%`)
              .join(', ')}`}
          />
          {wine.length > 0 && (
            <p className="text-[0.75rem] opacity-80">
              The odd ones out: the {andList(wine.map((w) => w.name.replace(/ Wine Shop$/, '')))} wine shops, which open at {clock(wine[0].sunday[0])} on Sundays.
            </p>
          )}
        </Panel>

        <Panel title="Time zones">
          <p>
            <strong>{pct(zones.Pacific, s.stores)}%</strong> of stores run on Pacific time, more than on Eastern ({pct(zones.Eastern, s.stores)}%). Arizona’s {s.arizona} stay on
            standard time all year.
          </p>
          <ShareBar
            parts={s.zones.map(([z, n]) => ({ key: z, label: z, value: n }))}
            label={`Stores by time zone: ${s.zones.map(([z, n]) => `${z} ${n}`).join(', ')}`}
          />
          <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-[0.75rem] tabular-nums" aria-hidden>
            {s.zones.map(([z, n], i) => (
              <li key={z} className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 border border-[var(--tj-ink)]/50" style={{ background: SHARE_FILLS[i % SHARE_FILLS.length][0] }} />
                {z} {n}
              </li>
            ))}
          </ul>
          <p>
            From the first opening ({clock(s.hours.openSpan.first[1])} {s.hours.openSpan.first[0]}) to the last closing ({clock(s.hours.openSpan.last[1])}{' '}
            {s.hours.openSpan.last[0]}), some Trader Joe’s is open <strong>{s.hours.openSpan.hours} hours</strong> a day.
          </p>
        </Panel>

        <Panel title="Elevation">
          <p>
            The typical store stands <strong>{fmt(s.elevation.median)} feet</strong> above sea level. {s.elevation.under100Share}% are under 100 feet; {s.elevation.over5000} are over
            5,000 ({andList(s.elevation.highStates.map(([c, n]) => `${n} in ${name(c)}`))}).
          </p>
          <Columns
            values={bins(s.elevation.bins)}
            edges={['100', '500', '1k', '2k', '3k', '4k', '5k', '6k']}
            unit="ft"
            label={`Stores by elevation: ${s.elevation.bins.map(([lo, hi, c]) => `${lo === null ? `under ${hi}` : hi === null ? `${lo} or more` : `${lo} to ${hi}`} feet, ${c}`).join('; ')}`}
          />
          {s.elevation.belowSea.length > 0 && (
            <p className="text-[0.75rem] opacity-80">
              {s.elevation.belowSea.length} stand below sea level, in {andList([...new Set(s.elevation.belowSea.map((n) => store(n)?.city).filter((c): c is string => Boolean(c)))])},{' '}
              {store(s.elevation.belowSea[0])?.state}.
            </p>
          )}
        </Panel>

        <Panel title="Bags and stores">
          <p>
            <strong>{s.bags.total}</strong> state and city bags since {s.bags.firstYear} ({s.bags.current} current, {s.bags.retired} retired). {s.bags.peak[0]} was the big year, with{' '}
            {s.bags.peak[1]}.
          </p>
          <Columns
            values={s.bags.years.map(([, n]) => n)}
            names={s.bags.years.map(([y]) => `’${String(y).slice(2)}`)}
            showValues
            label={`State and city bags released each year: ${s.bags.years.map(([y, n]) => `${y}, ${n}`).join('; ')}`}
          />
          <p className="text-[0.75rem] opacity-80">
            California has {s.bags.most[0][1]} stores for {s.bags.most[0][2]} bags; {andList(s.bags.fewest.filter(([, n]) => n === s.bags.fewest[0][1]).map(([c]) => name(c)))} have{' '}
            {s.bags.fewest[0][1]} stores and a bag each. No bag yet: {andList(s.bags.noBag.map(([c, n]) => `${name(c)} (${n})`))}.
          </p>
        </Panel>

        <Panel title="On the road">
          <p>
            <strong>{s.interstates.within3}%</strong> of stores are within 3 miles of an Interstate, {s.interstates.within10}% within 10.
            {roadFar && ` The farthest from one is ${roadFar.name}, ${roadFar.state}, about ${s.interstates.farthest.miles} miles.`}
          </p>
          {northmost && southmost && eastmost && westmost && (
            <p>
              The stores reach {fmt(s.spread.northSouth)} miles north to south ({northmost.city}, {northmost.state} to {southmost.city}, {southmost.state}) and {fmt(s.spread.eastWest)}{' '}
              miles across ({westmost.city}, {westmost.state} to {eastmost.city}, {eastmost.state}).
            </p>
          )}
          <p>
            Their center of gravity is in {name(s.spread.center.state ?? '') || 'the middle'}, about {s.spread.center.miles} miles {s.spread.center.direction} of {s.spread.center.city}.
          </p>
        </Panel>
      </div>
    </div>
  )
}

function Numbers({ data }: { data: AtlasData }) {
  const geo = useGeo()
  if (!geo) return <p className="italic text-xs opacity-70">Counting…</p>
  const s = geo.stats
  const hot = hotspotSummary(data)
  const lonely = data.stores.get(s.loneliest.store)
  const verdict = s.ratio < 0.5 ? 'strongly clustered' : s.ratio < 0.9 ? 'clustered' : s.ratio <= 1.1 ? 'about random' : 'evenly spread'
  return (
    <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
      <div className="space-y-2">
        <p>
          Stores are <strong>{verdict}</strong>: the average store is {s.meanNearestMi} miles from its nearest neighbor, against {s.expectedMi} if the same{' '}
          {s.stores} were scattered at random over the lower 48.
        </p>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-[0.75rem] max-w-sm">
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
      </div>
      <div>
        <RipleyChart points={s.ripley} />
        <p className="mt-1 text-[0.7rem] italic opacity-70">
          A ratio under 1 means clustered (Clark-Evans test). The curve is Ripley’s L(d) − d: above zero, stores bunch together at that distance; it peaks
          around 50–100 miles, the size of a metro area. No edge correction, so the far end dips.
        </p>
      </div>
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
