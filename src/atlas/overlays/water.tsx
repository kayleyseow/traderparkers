import { labelScale } from '../labels'
import { useJson } from '../useJson'
import type { AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

/** scripts/build-atlas-water.mjs (Natural Earth): rivers and lakes as paths, plus where to name them. */
type Water = {
  rivers: { n: string; d: string }[]
  lakes: { n: string; d: string }[]
  labels: ({ n: string; kind: 'river'; d: string } | { n: string; kind: 'great' | 'lake'; x: number; y: number; a: number })[]
}

// Hand-tinted water, like the blue wash on an old engraved map.
export const WATER = '#4c6d8c'
const WATER_INK = '#36536f'
const BIG = new Set(['Mississippi', 'Missouri', 'Ohio', 'Colorado', 'Columbia', 'Rio Grande', 'Arkansas', 'Tennessee', 'Red', 'Yukon'])
// Zoom (on screen) where river names and the smaller lakes' names show.
const RIVER_NAMES_ZOOM = 2
const LAKE_NAMES_ZOOM = 2.5

function Draw({ scale, zoom, inset, unitPx }: DrawContext) {
  const w = useJson<Water>('atlas-water.json')
  if (!w) return null
  const eff = scale * zoom
  const u = 1 / (unitPx * eff)
  const fit = labelScale(unitPx)
  const halo = { stroke: '#fbf5e6', strokeOpacity: 0.85, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const }
  return (
    <g aria-hidden className="pointer-events-none">
      <path d={w.lakes.map((l) => l.d).join('')} fill="var(--tj-cream)" stroke={WATER} strokeWidth={0.7 * u} strokeLinejoin="round" />
      <g fill="none" stroke={WATER} strokeLinecap="round" strokeLinejoin="round">
        <path d={w.rivers.filter((r) => !BIG.has(r.n)).map((r) => r.d).join('')} strokeWidth={0.8 * u} strokeOpacity={0.85} />
        <path d={w.rivers.filter((r) => BIG.has(r.n)).map((r) => r.d).join('')} strokeWidth={1.4 * u} />
      </g>
      <g className="font-[var(--tj-body)]" fill={WATER_INK} style={{ fontStyle: 'italic', fontWeight: 600 }}>
        {w.labels.map((l, i) => {
          if (l.kind === 'river') {
            if (eff < RIVER_NAMES_ZOOM) return null
            const id = `atlas-river-${inset ? 'inset' : 'main'}-${i}`
            return (
              <g key={l.n}>
                <path id={id} d={l.d} fill="none" stroke="none" />
                <text dy={-3 * u} {...halo} strokeWidth={2.2 * u} style={{ fontSize: 9 * fit * u, letterSpacing: '0.12em' }}>
                  <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">
                    {l.n}
                  </textPath>
                </text>
              </g>
            )
          }
          if (l.kind === 'lake' && eff < LAKE_NAMES_ZOOM) return null
          const size = (l.kind === 'great' ? 8.5 : 8) * fit * u
          return (
            <text
              key={l.n}
              x={l.x}
              y={l.y}
              dy="0.35em"
              textAnchor="middle"
              transform={`rotate(${l.a} ${l.x} ${l.y})`}
              {...halo}
              strokeWidth={2 * u}
              style={{ fontSize: size, letterSpacing: l.kind === 'great' ? '0.16em' : '0.08em' }}
            >
              {l.kind === 'great' ? l.n.replace(/^Lake /, 'L. ').toUpperCase() : l.n}
            </text>
          )
        })}
      </g>
    </g>
  )
}

/** G6: the big rivers and lakes (Natural Earth), with the Great Lakes and the big rivers named. */
export const waterOverlay: AtlasOverlay = {
  id: 'water',
  label: 'Rivers & lakes',
  group: 'Geography',
  z: 15,
  icon: (
    <svg aria-hidden width={14} height={10} viewBox="0 0 14 10" className="block shrink-0">
      <path d="M1 7 C4 2, 6 9, 9 4 S12 3, 13 2" fill="none" stroke={WATER} strokeWidth={1.6} strokeLinecap="round" />
    </svg>
  ),
  Draw,
  legend: () => <li className="normal-case tracking-normal font-normal italic">The big rivers and lakes; river names show as you zoom in.<Cite to="naturalearth" /></li>,
}
