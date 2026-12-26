import { toMap } from '../../map/projection'
import { LabelGrid, inView, labelScale, textWidth, type Box } from '../labels'
import { placeRegionLabels } from './regions'
import type { AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

const BASE = import.meta.env.BASE_URL

/**
 * The big physical features, each named along a line through it ([lng, lat],
 * drawn west to east, or north to south for the ranges that run that way).
 * Ranges get spaced capitals; basins, plains and deserts spaced lowercase.
 * Listed in the order they claim room.
 */
const FEATURES: { n: string; line: [number, number][]; range?: boolean }[] = [
  { n: 'Rocky Mountains', range: true, line: [[-114.6, 48.4], [-112.6, 46.0], [-110.4, 43.6], [-107.6, 41.0], [-106.3, 38.6], [-105.7, 36.4]] },
  { n: 'Appalachian Mountains', range: true, line: [[-86.4, 33.9], [-84.0, 35.6], [-81.4, 37.2], [-79.2, 38.9], [-77.2, 40.6], [-75.2, 41.7]] },
  { n: 'Great Plains', line: [[-104.6, 43.6], [-102.2, 41.6], [-100.6, 38.6], [-100.2, 35.6]] },
  { n: 'Sierra Nevada', range: true, line: [[-121.3, 40.4], [-119.7, 38.0], [-118.0, 35.5]] },
  { n: 'Cascade Range', range: true, line: [[-121.5, 48.7], [-121.8, 46.6], [-122.0, 44.6], [-122.0, 42.4]] },
  { n: 'Great Basin', line: [[-118.6, 40.6], [-116.9, 40.0], [-115.0, 39.8]] },
  { n: 'Colorado Plateau', line: [[-112.4, 36.6], [-110.4, 37.4], [-108.4, 37.6]] },
  { n: 'Coast Ranges', range: true, line: [[-123.9, 41.6], [-123.4, 39.8], [-122.6, 38.2]] },
  { n: 'Mojave Desert', line: [[-117.9, 35.2], [-116.4, 35.0], [-115.2, 34.8]] },
  { n: 'Ozark Plateau', line: [[-94.0, 37.0], [-92.6, 36.9], [-91.2, 36.7]] },
  { n: 'Columbia Plateau', line: [[-120.4, 46.4], [-118.8, 46.9], [-117.6, 47.3]] },
  { n: 'Sonoran Desert', line: [[-114.4, 32.9], [-112.8, 32.4], [-111.4, 32.0]] },
  { n: 'Chihuahuan Desert', line: [[-106.8, 31.6], [-105.0, 30.9], [-103.4, 30.4]] },
  { n: 'Wasatch Range', range: true, line: [[-111.7, 41.8], [-111.6, 40.6], [-111.6, 39.6]] },
  { n: 'Black Hills', range: true, line: [[-104.2, 44.6], [-103.6, 44.0], [-103.4, 43.5]] },
  { n: 'Ouachita Mts.', range: true, line: [[-95.0, 34.6], [-94.0, 34.7], [-93.0, 34.6]] },
  { n: 'Adirondacks', range: true, line: [[-75.2, 44.4], [-74.4, 43.9], [-73.8, 43.6]] },
  { n: 'Brooks Range', range: true, line: [[-158.0, 68.0], [-152.0, 68.3], [-146.0, 68.2]] },
  { n: 'Alaska Range', range: true, line: [[-153.6, 61.4], [-150.4, 63.0], [-146.0, 63.4]] },
]

const INK = '#5a4128'

/** Each feature's line in map units, smoothed, with its length. Built once. */
const LINES = FEATURES.map((f) => {
  let pts = f.line.map((p) => toMap(p)).filter((p): p is [number, number] => !!p)
  // Two rounds of corner cutting for a gentle curve.
  for (let k = 0; k < 2; k++) {
    const next: [number, number][] = [pts[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]])
    }
    next.push(pts[pts.length - 1])
    pts = next
  }
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return { ...f, pts, len, d: 'M' + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L') }
})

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

/** The feature names that fit, with their boxes; time zone and train names keep clear of them. */
export function placeTerrainLabels(ctx: DrawContext) {
  const { scale, zoom, inset, view, unitPx, layers } = ctx
  const u = 1 / (unitPx * scale * zoom)
  const fit = labelScale(unitPx)
  // Names make room for each other and the region names; set in italic along their ranges, they read fine across a state's name.
  const grid = new LabelGrid(50 * u)
  if (layers.has('regions')) for (const r of placeRegionLabels(ctx)) grid.add(r.box)
  const named: { i: number; size: number; spacing: number; boxes: Box[] }[] = []
  LINES.forEach((l, i) => {
    const size = (l.range ? 9.4 : 9) * fit * u
    const spacing = l.range ? 0.28 : 0.2
    const text = l.range ? l.n.toUpperCase() : l.n
    const w = textWidth(text, size, spacing)
    // Too long for its line at this zoom: it'll fit once zoomed in.
    if (w > l.len) return
    const mid = l.len / 2
    if (!inView(view, ...pointAt(l.pts, mid), inset ? -w / 3 : 0)) return
    const boxes: Box[] = []
    for (let s = mid - w / 2; s <= mid + w / 2; s += size) {
      const [x, y] = pointAt(l.pts, s)
      boxes.push([x - size * 0.6, y - size * 0.6, x + size * 0.6, y + size * 0.6])
    }
    if (grid.tryAdd(...boxes)) named.push({ i, size, spacing, boxes })
  })
  return named
}

function Draw(ctx: DrawContext) {
  const { data, scale, zoom, inset } = ctx
  const eff = scale * zoom
  const named = placeTerrainLabels(ctx)
  // The relief is only so sharp; fade it as you zoom in past where it blurs.
  const opacity = 0.62 * Math.min(1, Math.sqrt(8 / eff))
  const clip = inset ? 'atlas-terrain-inset' : 'atlas-terrain'
  return (
    <g aria-hidden className="pointer-events-none">
      <clipPath id={clip}>
        <path d={data.map.nation} />
      </clipPath>
      {/* Shaded relief, multiplied over the states' colors so only the hills' shadows show. */}
      <image
        href={`${BASE}data/atlas-relief.webp`}
        x={0}
        y={0}
        width={975}
        height={610}
        preserveAspectRatio="none"
        clipPath={`url(#${clip})`}
        opacity={opacity}
        style={{ mixBlendMode: 'multiply' }}
      />
      <g className="font-[var(--tj-body)]" fill={INK} fillOpacity={0.95} stroke="#fbf5e6" strokeOpacity={0.7} strokeLinejoin="round" paintOrder="stroke">
        {named.map(({ i, size, spacing }) => {
          const l = LINES[i]
          const id = `atlas-terrain-${inset ? 'inset' : 'main'}-${i}`
          return (
            <g key={l.n}>
              <path id={id} d={l.d} fill="none" stroke="none" />
              <text dy="0.35em" strokeWidth={size * 0.22} style={{ fontSize: size, fontStyle: 'italic', fontWeight: 600, letterSpacing: `${spacing}em` }}>
                <textPath href={`#${id}`} startOffset={l.len / 2} textAnchor="middle">
                  {l.range ? l.n.toUpperCase() : l.n}
                </textPath>
              </text>
            </g>
          )
        })}
      </g>
    </g>
  )
}

/** G13: shaded relief from Natural Earth, with the big mountain ranges, plateaus, basins and deserts named. */
export const terrainOverlay: AtlasOverlay = {
  id: 'terrain',
  label: 'Terrain',
  group: 'The atlas',
  z: 4,
  icon: (
    <svg aria-hidden width={14} height={10} viewBox="0 0 14 10" className="block shrink-0">
      <path d="M0.5 9.5 L4.5 3 L6.5 6 L9 1.5 L13.5 9.5 Z" fill="var(--tj-ink)" fillOpacity={0.25} stroke="var(--tj-ink)" strokeWidth={0.9} strokeLinejoin="round" />
      <path d="M9 1.5 L10 6 L13.5 9.5 Z M4.5 3 L5 7 L6.5 6 Z" fill="var(--tj-ink)" fillOpacity={0.55} />
    </svg>
  ),
  Draw,
  legend: () => <li className="normal-case tracking-normal font-normal italic">Shaded relief, with the big ranges, plateaus and deserts named.<Cite to="naturalearth" /></li>,
}
