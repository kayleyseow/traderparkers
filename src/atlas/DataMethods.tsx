import type { ReactNode } from 'react'
import { useJson } from './useJson'
import Disclosure, { SMALL_CAPS } from './Disclosure'
import type { AtlasData } from './types'

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const toCsv = (rows: Record<string, unknown>[]) => {
  const cols = Object.keys(rows[0] ?? {})
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n'
}

function download(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const BUTTON =
  'h-8 px-2.5 border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[2px_2px_0_var(--tj-ink)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] disabled:opacity-40 disabled:pointer-events-none'

/** Where every piece of the atlas comes from: who, what it supplies, and a link. */
const SOURCES: [string, string, string?][] = [
  [
    'Trader Joe’s store locator',
    'Every store’s name, address, phone, coordinates and opening hours (traderjoes.com, read December 2026).',
    'https://locations.traderjoes.com/',
  ],
  ['This site’s Encyclopedia', 'The state and city bags, their years and photos; each photo is credited on its bag’s page.'],
  ['Landmarks', 'Spotted in each bag’s artwork, all five sides, and placed on the map by hand.'],
  [
    'US Census Bureau, 2020 Census',
    'Population: the center of population and count for all 84,414 census tracts in the 50 states and DC, the 2020 Gazetteer files (tract land areas and city locations) and the April 2020 population base for cities. Also the four Census regions.',
    'https://www.census.gov/geographies/reference-files/time-series/geo/centers-population.html',
  ],
  [
    'US Census Bureau, through us-atlas',
    'State and county shapes, from the Census cartographic boundary files as packaged by Mike Bostock’s us-atlas (ISC license).',
    'https://github.com/topojson/us-atlas',
  ],
  [
    'City names',
    'The biggest US cities and every state capital, compiled from Census population figures; every town with a store comes from the store addresses.',
  ],
  [
    'USGS, The National Map',
    'Each store’s ground elevation, from the Elevation Point Query Service (3D Elevation Program).',
    'https://apps.nationalmap.gov/epqs/',
  ],
  [
    'Natural Earth',
    'Rivers, lakes, Interstates, the shaded relief, and Canada, Mexico and the Great Lakes.',
    'https://www.naturalearthdata.com/',
  ],
  [
    'US DOT, Bureau of Transportation Statistics',
    'Time zone boundaries and Amtrak routes, from the National Transportation Atlas Database.',
    'https://www.bts.gov/ntad',
  ],
  [
    'US Naval Observatory',
    'The sun’s position for day and night, from its approximate solar coordinates formula, worked out for this moment (checked against NOAA’s solar calculator).',
    'https://aa.usno.navy.mil/faq/sun_approx',
  ],
]

function Term({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="mb-1.5 break-inside-avoid">
      <dt className="font-semibold">{term}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** T9: what the atlas is and how to use it, its downloads, sources and methods. */
export default function DataMethods({ data }: { data: AtlasData }) {
  const coords = useJson<Record<string, [number, number]>>('store-coords.json')
  const bagCount = [...data.bagsByRegion.values()].flat().length
  const bagStates = [...data.bagsByRegion.keys()].filter((s) => s !== 'DC').length
  const storeStates = [...data.storesByRegion.keys()].filter((s) => s !== 'DC').length

  const storeRows = () =>
    [...data.stores.entries()].map(([n, st]) => ({
      store: n,
      name: st.name,
      address: st.streetAddress,
      city: st.city,
      state: st.state,
      zip: st.zip,
      lat: coords?.[n]?.[1] ?? '',
      lng: coords?.[n]?.[0] ?? '',
      url: st.url,
    }))
  const bagRows = () =>
    [...data.bagsByRegion.values()].flat().map((b) => ({
      id: b.id,
      name: b.name,
      state: b.stateCode,
      year: b.year,
      retired: b.retired ? 'yes' : 'no',
      page: `${location.origin}${import.meta.env.BASE_URL}encyclopedia/${b.id}`,
    }))

  const files = [
    {
      label: 'Stores · GeoJSON',
      needsCoords: true,
      go: () =>
        download(
          'trader-joes-stores.geojson',
          'application/geo+json',
          JSON.stringify({
            type: 'FeatureCollection',
            features: storeRows()
              .filter((r) => r.lat !== '')
              .map(({ lat, lng, ...props }) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: props })),
          }),
        ),
    },
    { label: 'Stores · CSV', needsCoords: true, go: () => download('trader-joes-stores.csv', 'text/csv', toCsv(storeRows())) },
    { label: 'State & city bags · CSV', needsCoords: false, go: () => download('trader-joes-state-bags.csv', 'text/csv', toCsv(bagRows())) },
  ]

  return (
    <section aria-label="About this map" className="border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] p-4 md:p-5">
      <h3 className="text-[var(--tj-red)] text-2xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
        About this map
      </h3>
      <div className="mt-3 grid gap-x-8 gap-y-5 lg:grid-cols-3 font-[var(--tj-body)] text-[0.8rem] leading-snug">
        <div className="space-y-3 min-w-0">
          <p className="text-[0.9rem]">
            The Bag Map puts all {bagCount} Trader Joe’s state and city tote bags ({bagStates} states and DC have one) and all {data.stores.size.toLocaleString('en-US')} stores (in{' '}
            {storeStates} states and DC) on one map of the US.
          </p>
          <p>
            Shade the states by bags, stores or release year, switch on layers like store territories or distance contours, measure a trip, or sit back and take a
            tour. Every number here is worked out from the same store and bag data you can download below.
          </p>
          <div>
            <h4 className={`${SMALL_CAPS} opacity-70`}>Download the data</h4>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {files.map((f) => (
                <button key={f.label} type="button" onClick={f.go} disabled={f.needsCoords && !coords} className={`${SMALL_CAPS} ${BUTTON}`}>
                  ↓ {f.label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-[0.75rem] opacity-75">
            An unofficial fan project, not affiliated with Trader Joe’s. Store data changes; it was last read in December 2026.
          </p>
        </div>

        <div className="min-w-0 lg:col-span-2">
          <h4 className={`${SMALL_CAPS} text-[var(--tj-red)]`}>How to use it</h4>
          <ul className="mt-1.5 list-none sm:columns-2 gap-x-8 [&>li]:mb-1.5 [&>li]:break-inside-avoid [&>li]:pl-3 [&>li]:-indent-3">
            <li>
              • <strong>Zoom and move:</strong> scroll or pinch to zoom, drag to pan. The + and − buttons do the same, and the corners button shows the whole map again.
            </li>
            <li>
              • <strong>Click a state</strong> for its bags, or <strong>a store</strong> for its card: address, today’s hours and the bags it sells.
            </li>
            <li>
              • <strong>The Map Key</strong> picks one view to color the states and any number of layers on top, grouped as Bags, Stores and Geography.
            </li>
            <li>
              • <strong>Three tours</strong> under the map: Tour the bags (state by state, west to east), the road trip to every state bag, and the every-store tour.
              Each has Back, Play/Pause and Next; touching the map pauses it.
            </li>
            <li>
              • <strong>Ruler:</strong> click points on the map to measure the miles between them.
            </li>
            <li>
              • <strong>Search</strong> for a city, state, store or bag, or <strong>Jump to</strong> a metro area like the Bay Area or Chicago.
            </li>
            <li>
              • <strong>Northeast close-up</strong> magnifies the crowded Northeast, where the states are too small to click comfortably.
            </li>
            <li>
              • <strong>Keyboard:</strong> with the map focused, Tab through the states and press Enter for one; + and − zoom, 0 shows the whole map, the arrows pan once zoomed in; Escape
              ends a tour, puts the ruler away or closes a card.
            </li>
            <li>
              • <strong>Share it:</strong> the link in the address bar keeps the view, layers and spot, and Back undoes a view or layer change.
            </li>
          </ul>
        </div>

        <div className="min-w-0 lg:col-span-3">
          <Disclosure title="How to read each view">
            <dl className="md:columns-2 gap-x-8">
              <Term term="Bags">More bag designs, deeper red; gray means no bag yet.</Term>
              <Term term="Store density">How many stores a state has, pale gold to deep brown.</Term>
              <Term term="Stores × bags">Both at once: one of nine colors from the 3 × 3 key.</Term>
              <Term term="Rarity">How many stores sell each state’s bag. Fewer stores, rarer bag, deeper red.</Term>
              <Term term="Release year">When the state’s newest bag came out, oldest palest; play the timeline to watch them arrive.</Term>
              <Term term="Bag colors">Every state wears its bag’s main color.</Term>
              <Term term="Plain">Plain paper, so the layers on top stand out.</Term>
            </dl>
          </Disclosure>
          <Disclosure title="Glossary">
            <dl className="md:columns-2 gap-x-8">
              <Term term="Great-circle miles">The shortest distance over the globe, as the crow flies.</Term>
              <Term term="Voronoi territory">The patch of map closer to one store than to any other (the Store territories layer).</Term>
              <Term term="Distance contour">A line joining spots the same distance from the nearest store.</Term>
              <Term term="Hot spot (Gi*)">A hexagon with far more stores around it than chance would give (Getis-Ord Gi*), at 95% or 99% confidence.</Term>
              <Term term="Nearest-neighbor ratio">The average gap to the next store, divided by the gap if stores were scattered at random. Under 1 means clustered.</Term>
              <Term term="Center of gravity">The average spot of every store, where a flat map of them would balance.</Term>
              <Term term="Albers equal-area">The map’s projection: every state keeps its true area, at the cost of slightly bent shapes.</Term>
            </dl>
          </Disclosure>
          <Disclosure title="Questions">
            <dl className="md:columns-2 gap-x-8">
              <Term term="Why “as the crow flies”?">
                Every distance, tour and ruler reading is great-circle miles: straight over the globe, not along roads. A real drive is longer.
              </Term>
              <Term term="Why do Alaska and Hawaii have no dots?">
                Trader Joe’s has no stores there, nor in Mississippi, Montana, the Dakotas, West Virginia or Wyoming. Alaska and Hawaii are drawn in the usual inset spots.
              </Term>
              <Term term="Why are some stores wine shops?">
                In Colorado and Kentucky, wine is sold in a separate shop, often next door, which Trader Joe’s lists as a store of its own.
              </Term>
              <Term term="How current is it?">Stores, hours and coordinates were last read in December 2026. Bags follow this site’s Encyclopedia.</Term>
              <Term term="Is this official?">No. It’s an unofficial fan project, not affiliated with Trader Joe’s.</Term>
            </dl>
          </Disclosure>
          <Disclosure title="Sources">
            <ul className="max-w-3xl space-y-1.5">
              {SOURCES.map(([who, what, href]) => (
                <li key={who}>
                  <strong>
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[var(--tj-red)]">
                        {who}
                      </a>
                    ) : (
                      who
                    )}
                    .
                  </strong>{' '}
                  {what}
                </li>
              ))}
            </ul>
            <p className="max-w-3xl mt-2 opacity-80">
              Government sources are public domain; Natural Earth is public domain too. Trader Joe’s names and store details belong to Trader Joe’s; this is an
              unofficial fan project, not affiliated with them. Store data was last read in December 2026.
            </p>
          </Disclosure>
          <Disclosure title="Methods">
            <div className="space-y-1.5 max-w-3xl">
              <p>
                <strong>Map.</strong> Albers equal-area conic (the standard USA layout with Alaska and Hawaii moved in). Distances are great-circle miles.
              </p>
              <p>
                <strong>Layers.</strong> Contours: distance to the nearest store on a ~7-mile grid, traced with marching squares. Territories: each store’s Voronoi
                cell. Farthest point: the largest empty circle in the lower 48. Hexagons: ~50-mile cells; hot spots are Getis-Ord Gi* with two rings of
                neighbors. Center of gravity: mean center with a standard deviational ellipse. Bag colors: the strongest color bin in each bag’s photo.
              </p>
              <p>
                <strong>Numbers.</strong> Clustering: Clark-Evans nearest-neighbor ratio and Ripley’s L, no edge correction. Tours: nearest-neighbor routes
                improved with 2-opt and Or-opt. Interstate distances are measured on the map (about 3 miles per map unit), so they’re approximate; hours count
                only stores with posted hours.
              </p>
              <p>
                <strong>People.</strong> Who lives near a store: great-circle miles from each census tract’s center of population to the nearest store, adding up
                the tracts’ 2020 populations. Big cities are measured from their downtown point (other towns from the Census’s point for them), moved to the nearest
                populated tract only if it lands in empty land or water. Stores per area use Census land area (no water); stores per person use 2020 populations; DC is shown apart.
              </p>
              <p>
                <strong>For map nerds.</strong> G-function: share of stores with a neighbor within d, against complete spatial randomness, 1 − e^(−λπd²), over the
                lower 48’s land. Network: minimum spanning tree (Prim’s), cut at 10, 25 and 50 miles for single-linkage clusters. Territories: Voronoi cells on the
                equal-area map clipped exactly to the lower 48, with a Gini coefficient of their areas. Stores against people: Lorenz curve and Gini by state, and
                location quotients. Neighbors: global Moran’s I of stores per person, queen contiguity, 9,999 random permutations. Spread: standard distance around
                the mean center, and the convex hull’s land area on the equal-area map.
              </p>
            </div>
          </Disclosure>
        </div>
      </div>
    </section>
  )
}
