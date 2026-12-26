import { useMemo } from 'react'
import type { AtlasData, AtlasOverlay, DrawContext } from '../types'

const STEP = 50

type Center = { x: number; y: number }

/** Mean center of the stores and their standard deviational ellipse, in map units. */
export function centerOf(points: [number, number][]) {
  const n = points.length
  const x = points.reduce((a, p) => a + p[0], 0) / n
  const y = points.reduce((a, p) => a + p[1], 0) / n
  // Ellipse axes from the covariance matrix's eigenvectors.
  let sxx = 0, syy = 0, sxy = 0
  for (const [px, py] of points) {
    sxx += (px - x) ** 2
    syy += (py - y) ** 2
    sxy += (px - x) * (py - y)
  }
  sxx /= n
  syy /= n
  sxy /= n
  const tr = sxx + syy
  const det = sxx * syy - sxy * sxy
  const l1 = tr / 2 + Math.sqrt(Math.max(0, (tr * tr) / 4 - det))
  const l2 = tr / 2 - Math.sqrt(Math.max(0, (tr * tr) / 4 - det))
  const angle = (Math.atan2(l1 - sxx, sxy || 1e-9) * 180) / Math.PI
  return { x, y, rx: Math.sqrt(l1), ry: Math.sqrt(Math.max(0, l2)), angle }
}

/** Centers of the first 50, 100, 150… stores by store number (roughly opening order). */
export function drift(d: AtlasData): (Center & { n: number })[] {
  const ordered = Object.entries(d.storePoints).sort((a, b) => Number(a[0]) - Number(b[0]))
  const out: (Center & { n: number })[] = []
  for (let n = STEP; n < ordered.length + STEP; n += STEP) {
    const pts = ordered.slice(0, Math.min(n, ordered.length)).map(([, p]) => p)
    const c = centerOf(pts)
    out.push({ x: c.x, y: c.y, n: Math.min(n, ordered.length) })
  }
  return out
}

function Draw({ data, scale, zoom, inset }: DrawContext) {
  const all = useMemo(() => centerOf(Object.values(data.storePoints)), [data])
  const trail = useMemo(() => drift(data), [data])
  if (inset) return null
  const k = scale * zoom
  const first = trail[0]
  const s = 7 / k
  return (
    <g>
      <ellipse
        cx={all.x}
        cy={all.y}
        rx={all.rx}
        ry={all.ry}
        transform={`rotate(${all.angle} ${all.x} ${all.y})`}
        fill="rgba(251,245,230,0.12)"
        stroke="var(--tj-ink)"
        strokeWidth={1.2 / k}
        strokeDasharray={`${6 / k} ${3 / k}`}
        className="pointer-events-none"
      />
      <path
        d={'M' + trail.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join('L')}
        fill="none"
        stroke="var(--tj-red)"
        strokeWidth={1.4 / k}
        strokeDasharray={`${2 / k} ${2 / k}`}
        className="pointer-events-none"
      />
      {trail.map((c) => (
        <circle key={c.n} cx={c.x} cy={c.y} r={1.8 / k} fill="var(--tj-red)">
          <title>{`Center of the first ${c.n} stores by store number`}</title>
        </circle>
      ))}
      <text x={first.x} y={first.y - 6 / k} textAnchor="middle" fill="var(--tj-ink)" stroke="#fbf5e6" strokeWidth={2.4 / k} paintOrder="stroke" style={{ fontSize: 8 / k, fontStyle: 'italic' }} className="font-[var(--tj-body)]">
        first {first.n} stores
      </text>
      <g>
        <title>{`Center of all ${Object.keys(data.storePoints).length} stores`}</title>
        <path
          d={Array.from({ length: 10 }, (_, i) => {
            const a = -Math.PI / 2 + (i * Math.PI) / 5
            const r = i % 2 ? s * 0.45 : s
            return `${i ? 'L' : 'M'}${(all.x + r * Math.cos(a)).toFixed(2)},${(all.y + r * Math.sin(a)).toFixed(2)}`
          }).join('') + 'Z'}
          fill="var(--tj-red)"
          stroke="#fbf5e6"
          strokeWidth={1 / k}
        />
        <text x={all.x} y={all.y + s + 9 / k} textAnchor="middle" fill="var(--tj-red)" stroke="#fbf5e6" strokeWidth={2.6 / k} paintOrder="stroke" style={{ fontFamily: 'var(--tj-script)', fontSize: 12 / k }}>
          Center of Trader Joe’s
        </text>
      </g>
    </g>
  )
}

/** O17: the stores' center of gravity, its spread, and how it drifted as stores were added. */
export const centerOverlay: AtlasOverlay = {
  id: 'center',
  label: 'Center of gravity',
  group: 'Store geography',
  z: 52,
  icon: (
    <svg aria-hidden width={12} height={12} viewBox="-6 -6 12 12" className="block shrink-0">
      <path d="M0,-5L1.2,-1.6L4.8,-1.5L1.9,0.6L2.9,4L0,2L-2.9,4L-1.9,0.6L-4.8,-1.5L-1.2,-1.6Z" fill="var(--tj-red)" />
    </svg>
  ),
  Draw,
  legend: () => (
    <li className="normal-case tracking-normal font-normal italic">
      The star is the average location of every store; the dashed ellipse holds the typical spread. The red trail is the center of the first 50, 100,
      150… stores by store number, a rough stand-in for opening order (store numbers aren’t strictly chronological).
    </li>
  ),
}
