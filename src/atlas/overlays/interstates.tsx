import { LabelGrid, inView, labelScale, type Box } from '../labels'
import { useJson } from '../useJson'
import type { AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

/** scripts/build-atlas-roads.mjs (Natural Earth): one path per Interstate, and spots for route shields. */
type Roads = { roads: { n: string; d: string }[]; shields: { n: string; x: number; y: number }[] }

const ROAD = '#7a2a1c'
// Zoom (on screen) where route shields show.
const SHIELDS_ZOOM = 1.8

// An Interstate shield, about 14px across, centered on 0,0 (screen pixels).
const SHIELD = 'M-7,-6.5 Q-3.5,-8 0,-6.4 Q3.5,-8 7,-6.5 L7,0.5 Q7,5.8 0,8 Q-7,5.8 -7,0.5 Z'
const BAND = 'M-7,-6.5 Q-3.5,-8 0,-6.4 Q3.5,-8 7,-6.5 L7,-3 L-7,-3 Z'

function Draw({ scale, zoom, inset, view, unitPx }: DrawContext) {
  const r = useJson<Roads>('atlas-roads.json')
  if (!r) return null
  const eff = scale * zoom
  const u = 1 / (unitPx * eff)
  const fit = labelScale(unitPx)
  // The long-haul routes (numbers ending in 0 or 5) get first pick of the room for shields.
  const placed: { key: string; x: number; y: number; n: string }[] = []
  if (eff >= SHIELDS_ZOOM) {
    const grid = new LabelGrid(40 * u)
    const major = (n: string) => n.length <= 2 && /[05]$/.test(n)
    const list = [...r.shields].sort((a, b) => Number(major(b.n)) - Number(major(a.n)))
    for (const s of list) {
      if (!inView(view, s.x, s.y, inset ? -9 * u : 10 * u)) continue
      const w = (s.n.length > 1 ? 9 : 8) * fit * u
      // Shields keep a little space around them so the road between stays visible.
      const box: Box = [s.x - w - 14 * u, s.y - w - 14 * u, s.x + w + 14 * u, s.y + w + 14 * u]
      if (!grid.tryAdd(box)) continue
      placed.push({ key: `${s.n}-${s.x}-${s.y}`, ...s })
    }
  }
  const main = r.roads.filter((x) => x.n.length <= 2)
  const spurs = r.roads.filter((x) => x.n.length > 2)
  return (
    <g aria-hidden className="pointer-events-none">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* A paper edge once zoomed in, so the roads lift off the state colors; at the whole map it would be too loud. */}
        {eff >= 2 && <path d={main.map((x) => x.d).join('')} stroke="#fbf5e6" strokeOpacity={0.5} strokeWidth={2.6 * u} />}
        <path d={spurs.map((x) => x.d).join('')} stroke={ROAD} strokeOpacity={0.6} strokeWidth={0.7 * u} />
        <path d={main.map((x) => x.d).join('')} stroke={ROAD} strokeOpacity={eff >= 2 ? 0.85 : 0.7} strokeWidth={(eff >= 2 ? 1.3 : 0.9) * u} />
      </g>
      {placed.map((s) => {
        const k = fit * u * (s.n.length > 1 ? 1.12 : 1)
        return (
          <g key={s.key} transform={`translate(${s.x} ${s.y}) scale(${k})`}>
            <path d={SHIELD} fill="var(--tj-ink)" stroke="#fbf5e6" strokeWidth={1.1} />
            <path d={BAND} fill="var(--tj-red)" />
            <text y={2.6} textAnchor="middle" fill="#fbf5e6" className="font-[var(--tj-body)]" style={{ fontSize: 7, fontWeight: 700 }}>
              {s.n}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/** G7: the Interstate highways (Natural Earth), with route shields as you zoom in. */
export const interstatesOverlay: AtlasOverlay = {
  id: 'interstates',
  label: 'Interstates',
  group: 'The atlas',
  z: 18,
  icon: (
    <svg aria-hidden width={12} height={12} viewBox="-8 -9 16 18" className="block shrink-0">
      <path d={SHIELD} fill="var(--tj-ink)" />
      <path d={BAND} fill="var(--tj-red)" />
    </svg>
  ),
  Draw,
  legend: () => <li className="normal-case tracking-normal font-normal italic">Interstate highways; route numbers show as you zoom in.<Cite to="naturalearth" /></li>,
}
