import { LabelGrid, inView, labelScale, textWidth, type Box } from '../labels'
import { useJson } from '../useJson'
import { placeStateNames } from './stateNames'
import { placeRegionLabels } from './regions'
import { placeTerrainLabels } from './terrain'
import type { AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

/**
 * scripts/build-atlas-timezones.mjs (US Census county shapes via us-atlas, each
 * county's zone from the US DOT's NTAD Time Zones): the lines between zones,
 * label spots for each zone (best first), and spots along the lines with the
 * zone on each side (p: toward +normal, m: the other way).
 */
type Zones = {
  lines: string
  zones: { n: string; at: [number, number][] }[]
  ticks: { x: number; y: number; nx: number; ny: number; p: string; m: string }[]
}

// Zoom (on screen) where the zones are named on each side of their lines.
const TICKS_ZOOM = 3

function Draw(ctx: DrawContext) {
  const { scale, zoom, inset, view, unitPx, layers } = ctx
  const z = useJson<Zones>('atlas-timezones.json')
  if (!z) return null
  const eff = scale * zoom
  const u = 1 / (unitPx * eff)
  const fit = labelScale(unitPx)
  const grid = new LabelGrid(60 * u)
  if (layers.has('states')) for (const s of placeStateNames(ctx)) grid.add(s.box)
  if (layers.has('regions')) for (const r of placeRegionLabels(ctx)) grid.add(r.box)
  if (layers.has('terrain')) for (const t of placeTerrainLabels(ctx)) for (const b of t.boxes) grid.add(b)

  // Big zone names: the first spot of each zone that's in view and clear.
  const big: { key: string; x: number; y: number; text: string; size: number }[] = []
  const bigSize = 12.5 * fit * u
  for (const zone of z.zones) {
    const text = zone.n.toUpperCase()
    const w = textWidth(text, bigSize, 0.62)
    for (const [x, y] of zone.at) {
      if (!inView(view, x, y, inset ? -w / 2 : 0)) continue
      const box: Box = [x - w / 2, y - bigSize * 0.65, x + w / 2, y + bigSize * 0.65]
      if (!grid.tryAdd(box)) continue
      big.push({ key: zone.n, x, y, text, size: bigSize })
      break
    }
  }

  // Zoomed in: small names either side of the line, so you can tell which side is which.
  const small: { key: string; x: number; y: number; text: string; anchor: 'start' | 'end' | 'middle' }[] = []
  const smallSize = 7.5 * fit * u
  if (eff >= TICKS_ZOOM) {
    const gap = 5 * u
    // At most one pair per SPACING screen pixels along the lines.
    const SPACING = 170 * u
    const kept: [number, number][] = []
    for (const t of z.ticks) {
      if (!inView(view, t.x, t.y, 4 * u)) continue
      if (kept.some(([x, y]) => Math.hypot(x - t.x, y - t.y) < SPACING)) continue
      const across = Math.abs(t.nx) >= Math.abs(t.ny)
      const sides = [
        { text: t.p.toUpperCase(), s: 1 },
        { text: t.m.toUpperCase(), s: -1 },
      ].map(({ text, s }) => {
        const w = textWidth(text, smallSize, 0.25)
        const h = smallSize * 1.1
        // Beside a north–south line, the names sit left and right; beside an east–west one, above and below.
        if (across) {
          const right = t.nx * s > 0
          const x = t.x + (right ? gap : -gap)
          return { text, x, y: t.y, anchor: right ? ('start' as const) : ('end' as const), box: [right ? x : x - w, t.y - h / 2, right ? x + w : x, t.y + h / 2] as Box }
        }
        const below = t.ny * s > 0
        const y = t.y + (below ? gap + h / 2 : -gap - h / 2)
        return { text, x: t.x, y, anchor: 'middle' as const, box: [t.x - w / 2, y - h / 2, t.x + w / 2, y + h / 2] as Box }
      })
      if (!grid.tryAdd(sides[0].box, sides[1].box)) continue
      kept.push([t.x, t.y])
      for (const s of sides) small.push({ key: `${t.x},${t.y},${s.text}`, x: s.x, y: s.y, text: s.text, anchor: s.anchor })
    }
  }

  return (
    <g aria-hidden className="pointer-events-none">
      <g fill="none" strokeLinejoin="round">
        <path d={z.lines} stroke="#fbf5e6" strokeOpacity={0.55} strokeWidth={3.4 * u} />
        <path d={z.lines} stroke="var(--tj-ink)" strokeOpacity={0.85} strokeWidth={1.3 * u} strokeDasharray={`${5 * u} ${2.6 * u} ${1.2 * u} ${2.6 * u}`} />
      </g>
      <g className="font-[var(--tj-body)]" fill="var(--tj-ink)" stroke="#fbf5e6" strokeLinejoin="round" paintOrder="stroke">
        {big.map((b) => (
          <text
            key={b.key}
            x={b.x}
            y={b.y}
            dy="0.35em"
            textAnchor="middle"
            fillOpacity={0.62}
            strokeOpacity={0.7}
            strokeWidth={b.size * 0.2}
            style={{ fontSize: b.size, fontStyle: 'italic', fontWeight: 600, letterSpacing: '0.62em' }}
          >
            {b.text}
          </text>
        ))}
        {small.map((s) => (
          <text
            key={s.key}
            x={s.x}
            y={s.y}
            dy="0.35em"
            textAnchor={s.anchor}
            fillOpacity={0.75}
            strokeOpacity={0.85}
            strokeWidth={smallSize * 0.28}
            style={{ fontSize: smallSize, fontWeight: 600, letterSpacing: '0.25em' }}
          >
            {s.text}
          </text>
        ))}
      </g>
    </g>
  )
}

/** G10: the time zone lines (they follow county lines), with each zone named. */
export const timeZonesOverlay: AtlasOverlay = {
  id: 'timezones',
  label: 'Time zones',
  group: 'The atlas',
  z: 22,
  icon: (
    <svg aria-hidden width={12} height={12} viewBox="0 0 12 12" className="block shrink-0">
      <circle cx={6} cy={6} r={5} fill="none" stroke="var(--tj-ink)" strokeWidth={1} />
      <path d="M6 2.8 V6 L8.3 7.4" fill="none" stroke="var(--tj-ink)" strokeWidth={1.1} strokeLinecap="round" />
    </svg>
  ),
  Draw,
  legend: () => (
    <li className="normal-case tracking-normal font-normal italic">
      Pacific, Mountain, Central and Eastern, plus Alaska and Hawaii. The lines follow county lines, as the real ones do.
      <Cite to={['bts', 'usatlas']} />
    </li>
  ),
}
