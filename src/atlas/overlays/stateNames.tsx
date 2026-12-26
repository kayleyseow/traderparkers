import { inNeCrop } from '../../map/geometry'
import { LabelGrid, inView, labelScale, textWidth, type Box } from '../labels'
import { NUDGE, boxes } from './storeCounts'
import type { AtlasOverlay, DrawContext } from '../types'

// Zoom (on screen) where the two-letter codes give way to full names.
const FULL_NAMES_ZOOM = 2.5

type Placed = { id: string; x: number; y: number; text: string; size: number; spacing: number; box: Box }

/** The state labels that fit, largest states first; also the room city names keep clear of. */
export function placeStateNames({ data, scale, zoom, inset, view, unitPx, layers }: DrawContext): Placed[] {
  const eff = scale * zoom
  const u = 1 / (unitPx * eff)
  const full = eff >= FULL_NAMES_ZOOM
  const b = boxes(data.map)
  // The two-letter codes shrink a little on a phone-sized map so they fit inside their states.
  const size = (full ? Math.min(13, 9.5 + zoom * 0.5) * labelScale(unitPx) : Math.max(6.5, Math.min(9, 8.4 * Math.sqrt(unitPx * scale)))) * u
  const spacing = full ? 0.22 : 0.08
  // Store counts sit on the same spot; the name moves up out of their way.
  const countsUp = layers.has('counts') ? (10 / (scale * Math.min(zoom, 3))) / 2 + size / 2 + 1.5 * u : 0
  const grid = new LabelGrid(60 * u)
  const out: Placed[] = []
  const regions = data.map.regions
    .filter((r) => r.id !== 'DC')
    .map((r) => ({ r, area: (b.get(r.id)?.w ?? 0) * (b.get(r.id)?.h ?? 0) }))
    .sort((a, c) => c.area - a.area)
  for (const { r } of regions) {
    const [x, y0] = NUDGE[r.id] ?? r.centroid
    const box0 = b.get(r.id)
    const small = !box0 || Math.max(box0.w, box0.h) < 55
    // Small Northeast states are named in the close-up, or once zoomed in.
    if (!inset && small && inNeCrop(x, y0) && eff < FULL_NAMES_ZOOM) continue
    if (inset && !inNeCrop(x, y0)) continue
    const y = y0 - countsUp
    if (!inView(view, x, y, 20 * u)) continue
    const text = (full ? r.name : r.id).toUpperCase()
    const w = textWidth(text, size, spacing + 0.12)
    const box: Box = [x - w / 2, y - size * 0.6, x + w / 2, y + size * 0.6]
    if (inset && !(inView(view, box[0], box[1]) && inView(view, box[2], box[3]))) continue
    if (!grid.tryAdd(box)) continue
    out.push({ id: r.id, x, y, text, size, spacing, box })
  }
  return out
}

function Draw(ctx: DrawContext) {
  const placed = placeStateNames(ctx)
  return (
    <g aria-hidden className="pointer-events-none font-[var(--tj-body)]" style={{ fontWeight: 600 }}>
      {placed.map((p) => (
        <text
          key={p.id}
          x={p.x}
          y={p.y}
          dy="0.35em"
          textAnchor="middle"
          fill="#3b2e22"
          stroke="#fbf5e6"
          strokeOpacity={0.85}
          strokeWidth={p.size * 0.16}
          strokeLinejoin="round"
          paintOrder="stroke"
          style={{ fontSize: p.size, letterSpacing: `${p.spacing}em` }}
        >
          {p.text}
        </text>
      ))}
    </g>
  )
}

/** G2: state names: two-letter codes across the whole map, full names once zoomed in. */
export const stateNamesOverlay: AtlasOverlay = {
  id: 'states',
  label: 'State names',
  group: 'Geography',
  z: 43,
  icon: (
    <span aria-hidden className="inline-block w-3 text-center font-bold text-[0.5rem] leading-none tracking-normal">
      AB
    </span>
  ),
  Draw,
}
