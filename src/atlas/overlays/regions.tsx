import { toMap } from '../../map/projection'
import { LabelGrid, inView, labelScale, textWidth, type Box } from '../labels'
import { useJson } from '../useJson'
import { placeStateNames } from './stateNames'
import type { AtlasData, AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

/** The four US Census Bureau regions, by state (DC is in the South). Kept in step with scripts/build-atlas-regions.mjs. */
const REGIONS = [
  { id: 'West', tint: '#c9963a', states: ['AK', 'AZ', 'CA', 'CO', 'HI', 'ID', 'MT', 'NV', 'NM', 'OR', 'UT', 'WA', 'WY'], at: [[-113.6, 42.4], [-116.6, 44.8], [-110.0, 39.2]] },
  { id: 'Midwest', tint: '#5f8a4e', states: ['IL', 'IN', 'IA', 'KS', 'MI', 'MN', 'MO', 'NE', 'ND', 'OH', 'SD', 'WI'], at: [[-93.9, 43.1], [-97.8, 45.6], [-90.4, 40.6]] },
  { id: 'South', tint: '#b5523c', states: ['AL', 'AR', 'DE', 'DC', 'FL', 'GA', 'KY', 'LA', 'MD', 'MS', 'NC', 'OK', 'SC', 'TN', 'TX', 'VA', 'WV'], at: [[-89.6, 32.4], [-95.2, 33.6], [-85.0, 33.0]] },
  { id: 'Northeast', tint: '#3f6a9a', states: ['CT', 'ME', 'MA', 'NH', 'NJ', 'NY', 'PA', 'RI', 'VT'], at: [[-76.0, 41.9], [-74.6, 43.6], [-69.4, 45.6]] },
] as const

/** scripts/build-atlas-regions.mjs: the borders between the regions. */
type Regions = { lines: string }

const SHAPES = new WeakMap<AtlasData, { id: string; tint: string; d: string; stores: number }[]>()
function shapesOf(data: AtlasData) {
  let s = SHAPES.get(data)
  if (!s) {
    s = REGIONS.map((r) => ({
      id: r.id,
      tint: r.tint,
      d: data.map.regions.filter((m) => (r.states as readonly string[]).includes(m.id) && m.id !== 'DC').map((m) => m.d).join(''),
      stores: r.states.reduce((n, st) => n + (data.storesByRegion.get(st)?.length ?? 0), 0),
    }))
    SHAPES.set(data, s)
  }
  return s
}
// Label spots in map units, best first.
const ANCHORS = REGIONS.map((r) => r.at.map((p) => toMap(p as [number, number])).filter((p): p is [number, number] => !!p))

/** The region names that fit (clear of the state names), with their boxes; other layers' labels keep clear of them. */
export function placeRegionLabels(ctx: DrawContext) {
  const { data, scale, zoom, inset, view, unitPx, layers } = ctx
  const u = 1 / (unitPx * scale * zoom)
  const size = 10.5 * labelScale(unitPx) * u
  const grid = new LabelGrid(60 * u)
  if (layers.has('states')) for (const s of placeStateNames(ctx)) grid.add(s.box)
  const labels: { id: string; x: number; y: number; name: string; count: string; size: number; box: Box }[] = []
  shapesOf(data).forEach((s, i) => {
    const name = s.id.toUpperCase()
    const count = `${s.stores} stores`
    const w = textWidth(name, size, 0.42) + textWidth(` · ${count}`, size * 0.9, 0.06)
    for (const [x, y] of ANCHORS[i]) {
      if (!inView(view, x, y, inset ? -w / 2 : 0)) continue
      const box: Box = [x - w / 2, y - size * 0.7, x + w / 2, y + size * 0.7]
      if (!grid.tryAdd(box)) continue
      labels.push({ id: s.id, x, y, name, count, size, box })
      break
    }
  })
  return labels
}

function Draw(ctx: DrawContext) {
  const { data, scale, zoom, unitPx } = ctx
  const r = useJson<Regions>('atlas-regions.json')
  const u = 1 / (unitPx * scale * zoom)
  const shapes = shapesOf(data)
  const labels = placeRegionLabels(ctx)
  const size = labels[0]?.size ?? 0
  return (
    <g aria-hidden className="pointer-events-none">
      {shapes.map((s) => (
        <path key={s.id} d={s.d} fill={s.tint} fillOpacity={0.13} />
      ))}
      {r && (
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={r.lines} stroke="#fbf5e6" strokeOpacity={0.7} strokeWidth={4.6 * u} />
          <path d={r.lines} stroke="var(--tj-ink)" strokeOpacity={0.75} strokeWidth={2.4 * u} />
        </g>
      )}
      <g className="font-[var(--tj-body)]" fill="var(--tj-ink)" stroke="#fbf5e6" strokeOpacity={0.85} strokeWidth={size * 0.22} strokeLinejoin="round" paintOrder="stroke">
        {labels.map((l) => (
          <text key={l.id} x={l.x} y={l.y} dy="0.35em" textAnchor="middle" style={{ fontSize: size, fontWeight: 700, letterSpacing: '0.42em' }}>
            {l.name}
            <tspan style={{ fontSize: size * 0.9, fontWeight: 600, fontStyle: 'italic', letterSpacing: '0.06em' }}> · {l.count}</tspan>
          </text>
        ))}
      </g>
    </g>
  )
}

/** G9: the four Census regions, tinted, with their borders and store counts. */
export const regionsOverlay: AtlasOverlay = {
  id: 'regions',
  label: 'Census regions',
  group: 'Geography',
  z: 6,
  icon: (
    <svg aria-hidden width={12} height={12} viewBox="0 0 12 12" className="block shrink-0">
      <rect x={0.5} y={0.5} width={5.5} height={5.5} fill={REGIONS[0].tint} fillOpacity={0.6} />
      <rect x={6} y={0.5} width={5.5} height={5.5} fill={REGIONS[1].tint} fillOpacity={0.6} />
      <rect x={0.5} y={6} width={5.5} height={5.5} fill={REGIONS[2].tint} fillOpacity={0.6} />
      <rect x={6} y={6} width={5.5} height={5.5} fill={REGIONS[3].tint} fillOpacity={0.6} />
      <path d="M6 0.5 V11.5 M0.5 6 H11.5" stroke="var(--tj-ink)" strokeWidth={1.2} />
    </svg>
  ),
  Draw,
  legend: (data) => (
    <>
      {shapesOf(data).map((s) => (
        <li key={s.id} className="flex items-center gap-2">
          <svg aria-hidden width={10} height={10} className="block shrink-0 border border-[var(--tj-ink)]/60">
            <rect width={10} height={10} fill={s.tint} fillOpacity={0.45} />
          </svg>
          <span>
            {s.id} · <span className="normal-case tracking-normal font-normal">{s.stores} stores</span>
          </span>
        </li>
      ))}
      <li className="normal-case tracking-normal font-normal italic">The US Census Bureau’s four regions (DC counts in the South).<Cite to={['census', 'locator']} /></li>
    </>
  ),
}
