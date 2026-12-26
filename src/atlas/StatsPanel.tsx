import type { ReactNode } from 'react'
import { useGeo } from './useGeo'
import { hotspotSummary } from './overlays/hotspots'
import { andList, clock, useAtlasStats, type AtlasStats } from './atlasStats'
import { Columns, HBars, Lines, SHARE_FILLS, Scatter, ShareBar } from './charts'
import { SMALL_CAPS } from './Disclosure'
import { Cite, Claim, type SourceKey } from './sources'
import type { AtlasData } from './types'

const fmt = (n: number) => n.toLocaleString('en-US')

/** T10: what the store, hours, elevation, bag and Census data add up to, then the spatial statistics for map nerds. */
export default function StatsPanel({ data }: { data: AtlasData }) {
  const stats = useAtlasStats()
  return (
    <section aria-label="By the numbers" className="border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] p-4 md:p-5">
      <h3 className="text-[var(--tj-red)] text-2xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
        By the numbers
      </h3>
      {stats ? <Analysis data={data} s={stats} /> : <p className="mt-2 font-[var(--tj-body)] italic text-xs opacity-70">Counting…</p>}
      {/* For map nerds: the original clustering numbers lead, the other spatial statistics follow. Shown, not folded away. */}
      <div className="mt-6">
        <h3 className="text-[var(--tj-red)] text-xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
          For map nerds
        </h3>
        <div className="mt-3">
          <Panel title="How clustered are the stores?" cite={['locator', 'usatlas']}>
            <Numbers data={data} />
          </Panel>
        </div>
        {stats && <Nerds data={data} s={stats} />}
      </div>
    </section>
  )
}

function Headline({ value, children }: { value: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[var(--tj-red)] text-[2.1rem] leading-none font-black tracking-[-0.01em] [font-variant-numeric:lining-nums_tabular-nums]" style={{ fontFamily: 'var(--tj-body)' }}>
        {value}
      </div>
      <div className={`${SMALL_CAPS} mt-1 leading-snug`}>{children}</div>
    </div>
  )
}

function Panel({ title, cite, children }: { title: string; cite?: SourceKey[]; children: ReactNode }) {
  return (
    <div className="min-w-0 border-t-2 border-[var(--tj-ink)] pt-2">
      <h4 className={`${SMALL_CAPS} text-[var(--tj-red)]`}>
        {title}
        {cite && <Cite to={cite} />}
      </h4>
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
        <Headline value={fmt(s.stores)}>
          <Claim to="locator">stores on the map</Claim>
        </Headline>
        <Headline value={`${s.states.withStores} + DC`}>states with a Trader Joe’s</Headline>
        <Headline value={s.states.none.length}>
          states with none: <span className="normal-case tracking-normal font-normal">{s.states.none.join(', ')}</span>
        </Headline>
        <Headline value={`${fmt(s.routes.everyStore)} mi`}>to visit every store in one loop</Headline>
        <Headline value={`${fmt(s.routes.bagTrip)} mi`}>road trip to every state bag ({s.routes.bagStops} stops)
          <Cite to={['locator', 'encyclopedia']} />
        </Headline>
      </div>

      <div className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        <Panel title="Where the stores are" cite={['locator']}>
          <p>
            California alone has <strong>{s.states.top[0][1]}</strong> stores, {s.states.caShare}% of them: more than the {s.states.caBeatsBottom.states} smallest states
            put together ({s.states.caBeatsBottom.stores}). The top three hold {s.states.top3Share}%.
          </p>
          <HBars
            rows={s.states.top.map(([code, n]) => ({ key: code, label: code, value: n }))}
            xTitle="Trader Joe’s stores"
            yTitle="State"
            label={`Stores in the ten states with the most: ${s.states.top.map(([c, n]) => `${name(c)} ${n}`).join(', ')}`}
          />
          <p className="text-[0.75rem] opacity-80">
            {andList(s.states.singles.map(name))} {s.states.singles.length === 1 ? 'only has' : 'only have'} one store.
          </p>
        </Panel>

        <Panel title="How far to the next one" cite={['locator']}>
          <p>
            Half of all stores have another Trader Joe’s within <strong>{s.nearest.median} miles</strong>. {s.nearest.within['2']}% have one within 2 miles, {s.nearest.within['10']}% within 10; {s.nearest.over25} are more than 25 miles from the next.
          </p>
          <Columns
            values={bins(s.nearest.bins)}
            showValues
            yAxis
            xTitle="Miles to the nearest other Trader Joe’s"
            yTitle="Stores"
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

        <Panel title="Big cities" cite={['census', 'locator']}>
          <p>
            <Claim to="cities">
              <strong>{s.cities.within10}</strong> of the {s.cities.listed} biggest cities and state capitals have a Trader Joe’s within 10 miles.
            </Claim>{' '}
            The biggest in the lower 48 with none within 25:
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

        <Panel title="Opening hours" cite={['locator']}>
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
            xTitle="Share of stores opening at 8 am"
            yTitle="Time zone"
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

        <Panel title="Time zones" cite={['locator']}>
          <p>
            <Claim to="bts">
              <strong>{pct(zones.Pacific, s.stores)}%</strong> of stores run on Pacific time, more than on Eastern ({pct(zones.Eastern, s.stores)}%).
            </Claim> Arizona’s {s.arizona} stay on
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
            <Claim to="usgs">
              The typical store stands <strong>{fmt(s.elevation.median)} feet</strong> above sea level.
            </Claim> {s.elevation.under100Share}% are under 100 feet; {s.elevation.over5000} are over
            5,000 ({andList(s.elevation.highStates.map(([c, n]) => `${n} in ${name(c)}`))}).
          </p>
          <Columns
            values={bins(s.elevation.bins)}
            showValues
            yAxis
            xTitle="Feet above sea level"
            yTitle="Stores"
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

        <Panel title="Bags and stores" cite={['locator']}>
          <p>
            <Claim to="encyclopedia">
              <strong>{s.bags.total}</strong> state and city bags since {s.bags.firstYear} ({s.bags.current} current, {s.bags.retired} retired).
            </Claim> {s.bags.peak[0]} was the big year, with{' '}
            {s.bags.peak[1]}.
          </p>
          <Columns
            values={s.bags.years.map(([, n]) => n)}
            xTitle="Year released"
            yTitle="Bags"
            names={s.bags.years.map(([y]) => `’${String(y).slice(2)}`)}
            showValues
            label={`State and city bags released each year: ${s.bags.years.map(([y, n]) => `${y}, ${n}`).join('; ')}`}
          />
          <p className="text-[0.75rem] opacity-80">
            California has {s.bags.most[0][1]} stores for {s.bags.most[0][2]} bags; {andList(s.bags.fewest.filter(([, n]) => n === s.bags.fewest[0][1]).map(([c]) => name(c)))} have{' '}
            {s.bags.fewest[0][1]} stores and a bag each. No bag yet: {andList(s.bags.noBag.map(([c, n]) => `${name(c)} (${n})`))}.
          </p>
        </Panel>

        <Panel title="On the road" cite={['locator']}>
          <p>
            <Claim to="naturalearth">
              <strong>{s.interstates.within3}%</strong> of stores are within 3 miles of an Interstate, {s.interstates.within10}% within 10.
            </Claim>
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

      <div className="mt-5 grid gap-x-6 gap-y-5 md:grid-cols-2">
        <People data={data} s={s} />
        <Density data={data} s={s} />
      </div>
    </div>
  )
}

const millions = (n: number) => `${(n / 1e6).toFixed(1)} million`

function People({ data, s }: { data: AtlasData; s: AtlasStats }) {
  const p = s.people
  const name = (code: string) => data.map.regions.find((r) => r.id === code)?.name ?? code
  const far = p.farPlaces[0]
  const farStore = far && data.stores.get(far.store)
  return (
    <Panel title="Who lives near one" cite={['locator']}>
      <p>
        <Claim to="census">
          <strong>{millions(p.within['10'])}</strong> Americans, {Math.round(p.share['10'])}% of everyone, live within 10 miles of a Trader Joe’s.
        </Claim> {millions(p.within['5'])} (
        {Math.round(p.share['5'])}%) live within 5 miles, and {millions(p.within['25'])} ({Math.round(p.share['25'])}%) within 25.
      </p>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <div>
          <Lines
            series={[{ points: p.curve, dots: true }]}
            xTitle="Miles to the nearest Trader Joe’s (log scale)"
            yTitle="Americans"
            xLog
            xTicks={[1, 5, 25, 250]}
            xUnit="mi"
            yTicks={[0, 50, 100]}
            yMax={100}
            yFormat={(v) => `${v}%`}
            label={`Share of Americans within a distance of a Trader Joe’s: ${p.curve.map(([d, v]) => `${d} miles, ${v}%`).join('; ')}`}
          />
          <p className="text-[0.7rem] opacity-70">Share of Americans within this far of a store</p>
        </div>
        <div>
          <HBars
            rows={[...p.best, ...p.worst].map(([code, v]) => ({ key: code, label: code, value: v }))}
            xTitle="People within 10 miles of a store"
            yTitle="State"
            highlight={(code) => p.worst.some(([c]) => c === code)}
            format={(v) => `${Math.round(v)}%`}
            label={`Share of each state’s people within 10 miles of a store. Best served: ${p.best.map(([c, v]) => `${name(c)} ${v}%`).join(', ')}. Least served of the states with a store: ${p.worst
              .map(([c, v]) => `${name(c)} ${v}%`)
              .join(', ')}`}
          />
          <p className="text-[0.7rem] opacity-70">Within 10 miles, best (red) and worst (ink) served</p>
        </div>
      </div>
      <p>
        Best served is <strong>{name(p.best[0][0])}</strong>: {Math.round(p.best[0][1])}% of its people are within 10 miles of a store, more than {name(p.best[1][0])} (
        {Math.round(p.best[1][1])}%). Of the states with a store, {name(p.worst[0][0])} is least served, at {Math.round(p.worst[0][1])}%.
      </p>
      {far && farStore && (
        <p className="text-[0.75rem] opacity-80">
          The biggest city in the lower 48 more than 25 miles from a store is {far.name}, {far.state} ({fmt(far.pop)} people), {far.miles} miles from {farStore.name},{' '}
          {farStore.state}. Next: {andList(p.farPlaces.slice(1, 4).map((c) => `${c.name}, ${c.state} (${c.miles} mi)`))}.
        </p>
      )}
    </Panel>
  )
}

function Density({ data, s }: { data: AtlasData; s: AtlasStats }) {
  const d = s.density
  const name = (code: string) => data.map.regions.find((r) => r.id === code)?.name ?? code
  const beatCA = d.byArea.slice(0, d.caRank.area - 1).map(([c]) => name(c))
  return (
    <Panel title="Stores per square mile, and per person" cite={['census', 'locator']}>
      <p>
        Per square mile, <strong>{name(d.byArea[0][0])}</strong> is the most packed, with {d.byArea[0][1]} stores per 10,000 square miles of land
        {d.caRank.area > 1 && <>; {andList(beatCA)} all beat California, which comes {ordinal(d.caRank.area)}</>}. Per person, California is{' '}
        {d.caRank.people === 1 ? 'first' : ordinal(d.caRank.people)}, with {d.byPeople.find(([c]) => c === 'CA')?.[1]} stores per million people.
      </p>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <div>
          <HBars
            rows={d.byArea.map(([code, v]) => ({ key: code, label: code, value: v }))}
            xTitle="Stores per 10,000 sq mi of land"
            yTitle="State"
            format={(v) => v.toFixed(1)}
            highlight={(code) => code === 'CA'}
            label={`Stores per 10,000 square miles of land, top ${d.byArea.length} states: ${d.byArea.map(([c, v]) => `${name(c)} ${v}`).join(', ')}`}
          />
          <p className="text-[0.7rem] opacity-70">Per 10,000 sq mi (US: {d.nationalPer10k}); California in ink</p>
        </div>
        <div>
          <HBars
            rows={d.byPeople.map(([code, v]) => ({ key: code, label: code, value: v }))}
            xTitle="Stores per million people"
            yTitle="State"
            format={(v) => v.toFixed(1)}
            highlight={(code) => code === 'CA'}
            label={`Stores per million people, top ${d.byPeople.length} states: ${d.byPeople.map(([c, v]) => `${name(c)} ${v}`).join(', ')}`}
          />
          <p className="text-[0.7rem] opacity-70">Per million people (US: {d.nationalPerM})</p>
        </div>
      </div>
      {d.dc && (
        <p className="text-[0.75rem] opacity-80">
          DC is left off both charts: its {d.dc.stores} stores in {d.dc.landSqMi} square miles come to {fmt(d.dc.per10k)} per 10,000 square miles, and {d.dc.perM} per
          million people, ahead of every state on both. Fewest per person: {andList(d.lowestPerM.map(([c, v]) => `${name(c)} (${v})`))}.
        </p>
      )}
    </Panel>
  )
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`

function Dl({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-[0.75rem] max-w-sm">
      {rows.map(([t, d], i) => (
        <div key={i} className="contents">
          <dt className="opacity-75">{t}</dt>
          <dd className="text-right tabular-nums">{d}</dd>
        </div>
      ))}
    </dl>
  )
}

function Method({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-[0.7rem] italic opacity-70">{children}</p>
}

function Nerds({ data, s }: { data: AtlasData; s: AtlasStats }) {
  const n = s.nerds
  const store = (id: string) => data.stores.get(id)
  const place = (id: string) => {
    const st = store(id)
    return st ? `${st.city}, ${st.state}` : `store #${id}`
  }
  const name = (code: string) => data.map.regions.find((r) => r.id === code)?.name ?? code
  const g = n.g
  const at = (d: number) => g.curve.find(([x]) => x === d)
  const [gap0] = n.mst.longest
  const cut25 = n.mst.cuts.find((c) => c.cut === 25)
  const cut50 = n.mst.cuts.find((c) => c.cut === 50)
  const corridor = cut50?.top.find((c) => c.states.length > 3)
  const v = n.voronoi
  const big = store(v.biggest.store)
  const small = store(v.smallest.store)
  const caSqMi = 163_695
  const L = n.lorenz
  const M = n.moran
  const sp = n.spread
  const lower48 = data.map.regions.filter((r) => r.id !== 'AK' && r.id !== 'HI')
  return (
    <div className="mt-5 grid gap-x-6 gap-y-5 md:grid-cols-2">
      <Panel title="How near is the nearest store?" cite={['locator', 'census']}>
        <p>
          <strong>Far nearer than chance.</strong> {at(10)?.[1]}% of stores have another within 10 miles; scattered at random over the lower 48, only {at(10)?.[2]}% would.
        </p>
        <Dl
          rows={[
            ['Median gap to the next store', `${g.median} mi`],
            ['…if the stores were random', `${g.randomMedian} mi`],
            ['Neighbor within 5 mi', `${at(5)?.[1]}% vs ${at(5)?.[2]}%`],
            [`Widest gap, at ${g.widest[0]} mi`, `${g.widest[1]}% vs ${g.widest[2]}%`],
          ]}
        />
        <Lines
          series={[{ points: g.curve.map(([d, o]) => [d, o]) }, { points: [[0, 0], ...g.curve.map(([d, , r]): [number, number] => [d, r])], ink: true }]}
            xTitle="Miles to the nearest other store"
          yTitle="Stores"
          xTicks={[0, 10, 20, 30, 40]}
          xUnit="mi"
          yTicks={[0, 50, 100]}
          yMax={100}
          yFormat={(t) => `${t}%`}
          label={`Share of stores with another store within a distance, actual against random: ${g.curve.map(([d, o, r]) => `${d} miles, ${o}% against ${r}%`).join('; ')}`}
        />
        <Method>
          The nearest-neighbor G-function: the red line is the share of stores whose nearest store is within d miles; the dashed line is complete spatial randomness,
          1 − e^(−λπd²), with the same {s.stores} stores over the lower 48’s {fmt(g.landSqMi)} square miles of land.
        </Method>
      </Panel>

      <Panel title="The shortest network joining them" cite={['locator']}>
        {cut25 && (
          <p>
            <strong>
              At 25 miles the stores fall into {cut25.count} separate clusters
            </strong>
            ; the biggest is around {cut25.top[0].near.split(',')[0]}, with {cut25.top[0].stores} stores, then {cut25.top[1].near.split(',')[0]} ({cut25.top[1].stores}) and{' '}
            {cut25.top[2].near.split(',')[0]} ({cut25.top[2].stores}).
          </p>
        )}
        <Dl
          rows={[
            ['Total length of the network', `${fmt(n.mst.totalMiles)} mi`],
            ['Median link', `${n.mst.medianEdge} mi`],
            [`Longest link: ${place(gap0[0])} to ${place(gap0[1])}`, `${gap0[2]} mi`],
            ['Clusters, cutting links over 10 / 25 / 50 mi', n.mst.cuts.map((c) => c.count).join(' / ')],
          ]}
        />
        <Lines
          series={[{ points: n.mst.curve, dots: true }]}
            xTitle="Links longer than this cut (miles, log scale)"
          yTitle="Clusters left"
          xLog
          xTicks={[2, 10, 50, 200]}
          xUnit="mi"
          yTicks={[0, 300, 600]}
          label={`Clusters left after cutting every link longer than a distance: ${n.mst.curve.map(([d, c]) => `${d} miles, ${c}`).join('; ')}`}
        />
        <p className="text-[0.75rem]">
          That longest link is the line between East and West: cut it and the network splits into {n.mst.split[1]} stores on one side, {n.mst.split[0]} on the other.
          {corridor && ` At 50 miles the Northeast corridor joins up: ${corridor.stores} stores in ${corridor.states.length} states.`}
        </p>
        <Method>
          A minimum spanning tree (Prim’s algorithm) over great-circle miles: the shortest set of links that joins every store. Cutting its links longer than d gives
          single-linkage clusters; the chart counts them, lone stores included.
        </Method>
      </Panel>

      <Panel title="How big is each store’s territory?" cite={['locator']}>
        <p>
          <strong>Very unequal.</strong>{' '}
          <Claim to="usatlas">
            The typical store is the nearest for {fmt(v.median)} square miles, but {big ? `${big.name}, ${big.state}` : 'the biggest'} is the nearest for{' '}
            {fmt(v.biggest.sqMi)}
            {v.biggest.sqMi > caSqMi && ', more than all of California'}.
          </Claim>
        </p>
        <Dl
          rows={[
            ['Median territory', `${fmt(v.median)} sq mi`],
            ['Average territory', `${fmt(v.mean)} sq mi`],
            [`Smallest: ${small ? `${small.name}, ${small.state}` : 'one store'}`, `${v.smallest.sqMi} sq mi`],
            ['Over 10,000 sq mi', `${v.over10k} stores`],
            ['Land in the biggest tenth', `${v.top10Share}%`],
            ['Gini coefficient', v.gini.toFixed(2)],
          ]}
        />
        <Lines
          series={[{ points: v.lorenz }]}
            xTitle="Stores, smallest territory first"
          yTitle="Share of land"
          diagonal
          xTicks={[0, 50, 100]}
          yTicks={[0, 50, 100]}
          yMax={100}
          xUnit="% of stores"
          yFormat={(t) => `${t}%`}
          label={`Lorenz curve of territory sizes, smallest first: ${v.lorenz.map(([x, y]) => `${x}% of stores hold ${y}% of the land`).join('; ')}`}
        />
        <Method>
          Each store’s Voronoi cell on the equal-area map, clipped to the lower 48’s {fmt(v.lower48SqMi)} square miles. A grocery store and its wine shop at the same spot share
          one cell. The Lorenz curve stacks territories smallest first; the dashed line is every store getting the same.
        </Method>
      </Panel>

      <Panel title="Stores against people" cite={['census', 'locator']}>
        <p>
          <strong>Spread unevenly.</strong> The {L.lowHalf.people}% of Americans in the states with the fewest stores per person get {L.lowHalf.stores}% of the stores.
        </p>
        <Dl
          rows={[
            ['Gini coefficient, by state', L.gini.toFixed(2)],
            ...L.lqTop.slice(0, 3).map(([c, q]): [ReactNode, ReactNode] => [`${name(c)}`, `${q}× the US rate`]),
            ...L.lqBottom.slice(0, 2).map(([c, q]): [ReactNode, ReactNode] => [`${name(c)}`, `${q}×`]),
            ['States with none', `${L.zeroStates}`],
          ]}
        />
        <Lines
          series={[{ points: L.curve }]}
            xTitle="People, fewest stores per person first"
          yTitle="Share of stores"
          diagonal
          xTicks={[0, 50, 100]}
          yTicks={[0, 50, 100]}
          yMax={100}
          xUnit="% of people"
          yFormat={(t) => `${t}%`}
          label={`Lorenz curve of stores against people, states with the fewest stores per person first: ${L.curve
            .filter((_, i) => i % 5 === 0 || i === L.curve.length - 1)
            .map(([x, y]) => `${x}% of people, ${y}% of stores`)
            .join('; ')}`}
        />
        <Method>
          States (and DC) ordered by stores per person, with Census 2020 populations; on the dashed line every person would have the same share of stores. The
          multiples are location quotients: a state’s stores per person over the national {s.density.nationalPerM} per million{L.lqDC ? ` (DC: ${L.lqDC}×)` : ''}.
        </Method>
      </Panel>

      <Panel title="Do neighboring states look alike?" cite={['census', 'usatlas']}>
        <p>
          <strong>Yes.</strong> A state’s stores per person tend to match its neighbors’: the well-served West Coast sits together, and so do the states with none.
        </p>
        <Dl
          rows={[
            ["Moran’s I", M.I.toFixed(2)],
            ['…expected at random', M.expected.toFixed(2)],
            [`p (${fmt(M.perms)} shuffles)`, M.p < 0.001 ? '< 0.001' : M.p.toFixed(3)],
            ['Without DC', `I ${M.noDC.I.toFixed(2)}, p ${M.noDC.p < 0.001 ? '< 0.001' : M.noDC.p.toFixed(3)}`],
            ['Neighboring pairs', `${M.links}`],
          ]}
        />
        <Scatter
          points={M.scatter.filter(([c]) => c !== 'DC')}
            xTitle="A state’s stores per person (vs average)"
          yTitle="Its neighbors’ average"
          slope={M.I}
          highlight={['CA', 'OR', 'WA', 'MA']}
          label={`Each state’s stores per person (standardized) against its neighbors’ average: ${M.scatter.map(([c, x, y]) => `${c} ${x}, ${y}`).join('; ')}`}
        />
        <Method>
          Global Moran’s I of stores per million people over the lower 48 and DC, with queen contiguity (sharing a border or a corner, like the Four Corners) from the
          Census state shapes, rows standardized. The p-value counts how often shuffling the values among the states gives an I as high. DC is off the chart (z ={' '}
          {M.scatter.find(([c]) => c === 'DC')?.[1]}); the states with no store make the column of dots on the left.
        </Method>
      </Panel>

      <Panel title="How spread out are they?" cite={['locator', 'usatlas']}>
        <p>
          <strong>Out to the edges, and thin in the middle.</strong> The outline around every store takes in {sp.hullShare}% of the lower 48, yet half the stores are more than{' '}
          {fmt(sp.medianRadius)} miles from their center of gravity.
        </p>
        <Dl
          rows={[
            ['Standard distance', `${fmt(sp.standardMiles)} mi`],
            ['Stores within it', `${sp.insideShare}%`],
            ['Convex hull (land)', `${fmt(sp.hullLandSqMi)} sq mi`],
            ['Share of the lower 48', `${sp.hullShare}%`],
            ['Stores on the hull', `${sp.hullStores}`],
          ]}
        />
        <svg
          viewBox="40 20 900 560"
          className="mt-2 block w-full max-w-sm h-auto"
          role="img"
          aria-label={`The convex hull around every store, ${fmt(sp.hullLandSqMi)} square miles of land, ${sp.hullShare}% of the lower 48, with a circle one standard distance (${fmt(sp.standardMiles)} miles) around the center of gravity`}
        >
          {lower48.map((r) => (
            <path key={r.id} d={r.d} fill="var(--tj-ink)" fillOpacity={0.06} stroke="var(--tj-ink)" strokeOpacity={0.3} strokeWidth={1} />
          ))}
          <circle cx={sp.center[0]} cy={sp.center[1]} r={sp.standardMiles / 3.045} fill="none" stroke="var(--tj-ink)" strokeOpacity={0.7} strokeWidth={2} strokeDasharray="8 6" />
          <path d={`M${sp.hull.map(([x, y]) => `${x},${y}`).join('L')}Z`} fill="var(--tj-red)" fillOpacity={0.1} stroke="var(--tj-red)" strokeWidth={3} />
          <circle cx={sp.center[0]} cy={sp.center[1]} r={7} fill="var(--tj-red)" />
        </svg>
        <Method>
          Standard distance is the root-mean-square great-circle distance from the stores’ mean center; the dashed ring draws it (roughly, on the map). The red outline is the
          convex hull, measured on the equal-area map and clipped to land.
        </Method>
      </Panel>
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
    // Axis titles: distance along the bottom, how bunched up the left (as in charts.tsx).
    <svg viewBox={`0 0 ${W + 11} ${H + 11}`} className="w-full max-w-sm h-auto" role="img" aria-label={`Clustering by distance: ${points.map(([d, v]) => `${d} miles, ${v}`).join('; ')}`}>
      <text x={11 + (pad.l + W - pad.r) / 2} y={H + 9.5} textAnchor="middle" fontSize={7.5} fontStyle="italic" fill="var(--tj-ink)" opacity={0.75}>
        Distance between stores (log scale)
      </text>
      <text transform={`translate(7 ${(pad.t + H - pad.b) / 2}) rotate(-90)`} textAnchor="middle" fontSize={7.5} fontStyle="italic" fill="var(--tj-ink)" opacity={0.75}>
        Clustering, L(d) − d
      </text>
      <g transform="translate(11 0)">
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
      </g>
    </svg>
  )
}
