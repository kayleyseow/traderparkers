import type { MapData, View } from '../map/geometry'
import { toMap } from '../map/projection'
import { ATLAS_H, ATLAS_W } from './canvas'

const LATS = [25, 30, 35, 40, 45, 50]
const LNGS = [-125, -120, -115, -110, -105, -100, -95, -90, -85, -80, -75, -70, -65]

type Line = { deg: number; pts: [number, number][] }

// Lines of latitude and longitude every 5°, in the lower 48's projection
// (sampled every half degree so the curves stay smooth).
const LINES = (() => {
  const run = (f: (t: number) => [number, number], from: number, to: number) => {
    const pts: [number, number][] = []
    for (let t = from; t <= to + 1e-9; t += 0.5) {
      const p = toMap(f(t))
      if (p) pts.push([+p[0].toFixed(1), +p[1].toFixed(1)])
    }
    return pts
  }
  const lats: Line[] = LATS.map((lat) => ({ deg: lat, pts: run((lng) => [lng, lat], -132, -58) }))
  const lngs: Line[] = LNGS.map((lng) => ({ deg: lng, pts: run((lat) => [lng, lat], 20, 54) }))
  return { lats, lngs }
})()

const d = (pts: [number, number][]) => `M${pts.map((p) => p.join(',')).join('L')}`

/** Bounding box of an M/L/Z path, padded. */
function box(dPath: string, pad: number) {
  const n = dPath.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []
  const xs = n.filter((_, i) => i % 2 === 0)
  const ys = n.filter((_, i) => i % 2 === 1)
  const x = Math.min(...xs) - pad
  const y = Math.min(...ys) - pad
  return `M${x},${y}h${Math.max(...xs) + pad - x}v${Math.max(...ys) + pad - y}h${x - Math.max(...xs) - pad}Z`
}

/**
 * A faint engraved graticule every 5°, drawn under the states so it shows in
 * the sea and across Canada and Mexico. It's the lower 48's grid, so it stays
 * out of the Alaska and Hawaii boxes, which have their own projections.
 */
export function GraticuleLines({ map, zoom, unitPx }: { map: MapData; zoom: number; unitPx: number }) {
  const ak = map.regions.find((r) => r.id === 'AK')
  const hi = map.regions.find((r) => r.id === 'HI')
  return (
    <g aria-hidden className="pointer-events-none">
      <defs>
        <clipPath id="atlas-graticule-clip">
          <path clipRule="evenodd" d={`M0,0H${ATLAS_W}V${ATLAS_H}H0Z ${ak ? box(ak.d, 14) : ''} ${hi ? box(hi.d, 14) : ''}`} />
        </clipPath>
      </defs>
      <path
        d={[...LINES.lats, ...LINES.lngs].map((l) => d(l.pts)).join('')}
        clipPath="url(#atlas-graticule-clip)"
        fill="none"
        stroke="var(--tj-ink)"
        strokeOpacity={0.28}
        strokeWidth={0.7 / (unitPx * zoom)}
        strokeDasharray={`${5 / (unitPx * zoom)} ${2 / (unitPx * zoom)}`}
      />
    </g>
  )
}

/** Where a polyline crosses x = c (or y = c), if it does. */
function cross(pts: [number, number][], axis: 0 | 1, c: number): [number, number] | null {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if ((a[axis] - c) * (b[axis] - c) > 0 || a[axis] === b[axis]) continue
    const t = (c - a[axis]) / (b[axis] - a[axis])
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }
  return null
}

/** The degrees, small, where each line meets the right edge (latitude) and top edge (longitude) of what's on screen. */
export function GraticuleLabels({ view, zoom, unitPx }: { view: View; zoom: number; unitPx: number }) {
  const u = 1 / (unitPx * zoom)
  const size = 8 * u
  const inset = 4 * u
  const right = view.x + view.w - inset
  const top = view.y + inset
  const labels: { key: string; x: number; y: number; text: string; anchor: 'end' | 'middle'; dy: string }[] = []
  for (const l of LINES.lats) {
    const p = cross(l.pts, 0, right)
    if (p && p[1] > view.y + 14 * u && p[1] < view.y + view.h - 30 * u) labels.push({ key: `lat${l.deg}`, x: right, y: p[1] - 2 * u, text: `${l.deg}°N`, anchor: 'end', dy: '0' })
  }
  for (const l of LNGS.map((deg) => LINES.lngs.find((x) => x.deg === deg)!)) {
    const p = cross(l.pts, 1, top)
    if (p && p[0] > view.x + 20 * u && p[0] < view.x + view.w - 40 * u) labels.push({ key: `lng${l.deg}`, x: p[0], y: top, text: `${-l.deg}°W`, anchor: 'middle', dy: '0.9em' })
  }
  return (
    <g aria-hidden className="pointer-events-none font-[var(--tj-body)]" style={{ fontStyle: 'italic', fontWeight: 600 }}>
      {labels.map((l) => (
        <text
          key={l.key}
          x={l.x}
          y={l.y}
          dy={l.dy}
          textAnchor={l.anchor}
          fill="var(--tj-ink)"
          fillOpacity={0.6}
          stroke="#fbf5e6"
          strokeOpacity={0.7}
          strokeWidth={2 * u}
          paintOrder="stroke"
          style={{ fontSize: size, letterSpacing: '0.04em' }}
        >
          {l.text}
        </text>
      ))}
    </g>
  )
}
