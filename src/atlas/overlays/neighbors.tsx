import { useJson } from '../useJson'
import type { AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

/**
 * scripts/build-atlas-neighbors.mjs (Natural Earth 1:50m countries, public
 * domain): Canada and Mexico through the lower 48's own conic, the border
 * across the Great Lakes, and where to name each.
 */
type Neighbors = { canada: string; mexico: string; lakes: string; labels: Record<'CANADA' | 'MEXICO', [number, number]> }

// A touch greyer than the paper, so the neighbors read as land but not ours.
const LAND = '#e6dfcf'
// Everything outside the US, a little past the map's frame (with nonzero
// rules each state's own winding would leave holes, so this is evenodd).
const FRAME = 'M-100,-100H1075V710H-100Z'
// Alaska and Hawaii are moved insets, so their corner of the map isn't Mexico:
// with the neighbors showing, they get an inset's frame, and Mexico stays outside it.
const INSETS = 'M-2,458H210V520H341V613H-2Z'

function Draw({ data, scale, zoom, inset, unitPx }: DrawContext) {
  const n = useJson<Neighbors>('atlas-neighbors.json')
  if (!n) return null
  const eff = scale * zoom
  const u = 1 / (unitPx * eff)
  // Names grow only gently as the map zooms, like the ocean names.
  const g = 1 / (scale * Math.pow(zoom, 0.75))
  const id = inset ? 'atlas-neighbors-inset' : 'atlas-neighbors'
  return (
    <g aria-hidden className="pointer-events-none">
      <clipPath id={id}>
        <path d={FRAME + data.map.nation} clipRule="evenodd" />
      </clipPath>
      <clipPath id={`${id}-insets`}>
        <path d={FRAME + INSETS} clipRule="evenodd" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <g clipPath={`url(#${id}-insets)`}>
          <path d={n.canada + n.mexico} fill={LAND} stroke="var(--tj-ink)" strokeOpacity={0.45} strokeWidth={0.7 * u} strokeLinejoin="round" />
        </g>
      </g>
      <path d={INSETS} fill="none" stroke="var(--tj-ink)" strokeOpacity={0.7} strokeWidth={1 * u} />
      <path d="M210,520V613" fill="none" stroke="var(--tj-ink)" strokeOpacity={0.7} strokeWidth={1 * u} />
      {/* The border across the Great Lakes, as a dash-dot boundary line. */}
      <path
        d={n.lakes}
        fill="none"
        stroke="var(--tj-ink)"
        strokeOpacity={0.6}
        strokeWidth={0.9 * u}
        strokeDasharray={`${4 * u} ${1.8 * u} ${1 * u} ${1.8 * u}`}
        strokeLinecap="round"
      />
      {!inset && (
        <g className="font-[var(--tj-body)]" fill="var(--tj-ink)" fillOpacity={0.5} style={{ letterSpacing: '0.6em', fontWeight: 600 }}>
          {Object.entries(n.labels).map(([name, [x, y]]) => (
            <text key={name} x={x} y={y} dy="0.35em" textAnchor="middle" style={{ fontSize: 10 * g }}>
              {name}
            </text>
          ))}
        </g>
      )}
    </g>
  )
}

/** G11: Canada and Mexico, faintly, so the US has neighbors. */
export const neighborsOverlay: AtlasOverlay = {
  id: 'neighbors',
  label: 'Canada & Mexico',
  group: 'Geography',
  z: 2,
  icon: (
    <svg aria-hidden width={14} height={10} viewBox="0 0 14 10" className="block shrink-0">
      <rect x={0.5} y={0.5} width={13} height={9} fill={LAND} stroke="var(--tj-ink)" strokeOpacity={0.5} />
      <path d="M0.5 4 H13.5" stroke="var(--tj-ink)" strokeWidth={1} strokeDasharray="2.5 1 0.8 1" />
    </svg>
  ),
  Draw,
  legend: () => <li className="normal-case tracking-normal font-normal italic">Canada and Mexico, faintly, with the border across the Great Lakes.<Cite to="naturalearth" /></li>,
}
