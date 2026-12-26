import { useJson } from './useJson'
import type { AtlasData } from './types'

const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold'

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

/** T9: download the atlas's data and read how each layer is made. */
export default function DataMethods({ data }: { data: AtlasData }) {
  const coords = useJson<Record<string, [number, number]>>('store-coords.json')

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
    { label: 'Stores · CSV', go: () => download('trader-joes-stores.csv', 'text/csv', toCsv(storeRows())) },
    { label: 'State & city bags · CSV', go: () => download('trader-joes-state-bags.csv', 'text/csv', toCsv(bagRows())) },
  ]

  return (
    <details className="mt-3 border-t border-[var(--tj-ink)]/25 pt-2.5">
      <summary className={`${SMALL_CAPS} cursor-pointer opacity-60 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]`}>
        Data &amp; methods
      </summary>
      <div className="mt-2 space-y-2 font-[var(--tj-body)] text-[0.75rem] leading-snug">
        <ul className="space-y-1">
          {files.map((f) => (
            <li key={f.label}>
              <button type="button" onClick={f.go} disabled={!coords && f.label.startsWith('Stores')} className={`${SMALL_CAPS} underline underline-offset-4 hover:text-[var(--tj-red)] disabled:opacity-40`}>
                ↓ {f.label}
              </button>
            </li>
          ))}
        </ul>
        <p>
          <strong>Sources.</strong> Store addresses, coordinates and hours come from Trader Joe’s public store locator; elevations from the USGS
          elevation service; rivers, lakes and Interstates from Natural Earth (public domain, naturalearthdata.com); bags from this site’s Encyclopedia. This is an unofficial fan copy, not affiliated with Trader Joe’s.
        </p>
        <p>
          <strong>Map.</strong> Albers equal-area conic (the standard USA layout with Alaska and Hawaii moved in), drawn from the US Census state
          shapes. Distances are great-circle miles.
        </p>
        <p>
          <strong>Methods.</strong> Contours: distance to the nearest store on a ~7-mile grid, traced with marching squares. Territories: each
          store’s Voronoi cell. Farthest point: the largest empty circle in the lower 48. Hexagons: ~50-mile cells; hot spots are Getis-Ord Gi*
          with two rings of neighbors. Clustering: Clark-Evans nearest-neighbor ratio and Ripley’s L, no edge correction. Center of gravity:
          mean center with a standard deviational ellipse. Bag colors: the strongest color bin in each bag’s photo.
        </p>
        <p className="opacity-70">Store data changes; it was last read in December 2026.</p>
      </div>
    </details>
  )
}
