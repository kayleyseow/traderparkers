import { useMemo } from 'react'
import { LabelGrid, inView, labelScale, textWidth, type Box } from '../labels'
import { useJson } from '../useJson'
import { placeStateNames } from './stateNames'
import { placeRegionLabels } from './regions'
import { placeTerrainLabels } from './terrain'
import type { AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

/** scripts/build-atlas-rails.mjs (US DOT NTAD Amtrak Routes): the network as one path, and stretches to name the long-distance trains along. */
type Rails = { d: string; labels: { n: string; d: string }[] }

const RAIL = '#3a2c1f'
// Zoom (on screen) where the trains are named.
const NAMES_ZOOM = 2.5

/** Points along a path string of straight segments ("M x,y L x,y ..."), and its length. */
function polyline(d: string) {
  const pts = d
    .slice(1)
    .split('L')
    .map((xy) => xy.split(',').map(Number) as [number, number])
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return { pts, len }
}
/** The point `at` units along a polyline. */
function pointAt(pts: [number, number][], at: number): [number, number] {
  let s = 0
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (s + seg >= at) {
      const t = (at - s) / (seg || 1)
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]
    }
    s += seg
  }
  return pts[pts.length - 1]
}

function Draw(ctx: DrawContext) {
  const { scale, zoom, inset, view, unitPx, layers } = ctx
  const r = useJson<Rails>('atlas-rails.json')
  const lines = useMemo(() => r?.labels.map((l) => ({ ...l, ...polyline(l.d) })) ?? [], [r])
  if (!r) return null
  const eff = scale * zoom
  const u = 1 / (unitPx * eff)
  const fit = labelScale(unitPx)
  const size = 8 * fit * u
  const named: typeof lines = []
  if (eff >= NAMES_ZOOM) {
    const grid = new LabelGrid(50 * u)
    if (layers.has('states')) for (const s of placeStateNames(ctx)) grid.add(s.box)
    if (layers.has('regions')) for (const x of placeRegionLabels(ctx)) grid.add(x.box)
    if (layers.has('terrain')) for (const t of placeTerrainLabels(ctx)) for (const b of t.boxes) grid.add(b)
    for (const l of lines) {
      const w = textWidth(l.n, size, 0.1)
      if (w > l.len * 0.95) continue
      const mid = l.len / 2
      if (!inView(view, ...pointAt(l.pts, mid), inset ? -w / 2 : 0)) continue
      // Boxes along the stretch the name covers.
      const boxes: Box[] = []
      for (let s = mid - w / 2; s <= mid + w / 2; s += size) {
        const [x, y] = pointAt(l.pts, s)
        boxes.push([x - size * 0.7, y - size * 1.3, x + size * 0.7, y + size * 0.1])
      }
      if (grid.tryAdd(...boxes)) named.push(l)
    }
  }
  return (
    <g aria-hidden className="pointer-events-none">
      <g fill="none" stroke={RAIL} strokeLinejoin="round">
        {/* The classic railroad symbol: a thin line with cross-ties, as dashes on a wide stroke. */}
        {/* A paper edge, so the track still reads across the darkest states. */}
        <path d={r.d} stroke="#fbf5e6" strokeOpacity={0.5} strokeWidth={2.2 * u} strokeLinecap="round" />
        <path d={r.d} strokeOpacity={0.85} strokeWidth={0.9 * u} strokeLinecap="round" />
        <path d={r.d} strokeOpacity={0.7} strokeWidth={3.6 * u} strokeDasharray={`${0.8 * u} ${4.2 * u}`} />
      </g>
      {named.length > 0 && (
        <g className="font-[var(--tj-body)]" fill={RAIL} stroke="#fbf5e6" strokeOpacity={0.85} strokeWidth={size * 0.3} strokeLinejoin="round" paintOrder="stroke">
          {named.map((l, i) => {
            const id = `atlas-rail-${inset ? 'inset' : 'main'}-${i}`
            return (
              <g key={l.n}>
                <path id={id} d={l.d} fill="none" stroke="none" />
                <text dy={-3.2 * u} style={{ fontSize: size, fontStyle: 'italic', fontWeight: 600, letterSpacing: '0.1em' }}>
                  <textPath href={`#${id}`} startOffset={l.len / 2} textAnchor="middle">
                    {l.n}
                  </textPath>
                </text>
              </g>
            )
          })}
        </g>
      )}
    </g>
  )
}

/** G12: Amtrak's passenger routes as railroad track, with the long-distance trains named as you zoom in. */
export const railroadsOverlay: AtlasOverlay = {
  id: 'railroads',
  label: 'Amtrak routes',
  group: 'Geography',
  z: 19,
  icon: (
    <svg aria-hidden width={14} height={10} viewBox="0 0 14 10" className="block shrink-0">
      <path d="M0.5 5 H13.5" stroke={RAIL} strokeWidth={1} />
      <path d="M0.5 5 H13.5" stroke={RAIL} strokeWidth={5} strokeDasharray="1 2.4" />
    </svg>
  ),
  Draw,
  legend: () => <li className="normal-case tracking-normal font-normal italic">Amtrak’s passenger routes; the long-distance trains are named as you zoom in.<Cite to="bts" /></li>,
}
