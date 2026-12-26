import { useGeo } from '../useGeo'
import type { AtlasOverlay, DrawContext } from '../types'

// Heavier lines farther out, like index contours on a survey map.
const WEIGHT: Record<number, number> = { 30: 0.55, 60: 0.8, 120: 1.15, 240: 1.6 }

function Draw({ data, scale, zoom, inset }: DrawContext) {
  const geo = useGeo()
  if (!geo) return null
  const k = scale * zoom
  const clip = inset ? 'atlas-land-inset' : 'atlas-land'
  return (
    <g aria-hidden className="pointer-events-none">
      <clipPath id={clip}>
        <path d={data.map.nation} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d={geo.far} fill={`url(#${inset ? 'atlas-hatch-inset' : 'atlas-hatch'})`} />
        {geo.contours.map((c) => (
          <path
            key={c.miles}
            d={c.d}
            fill="none"
            stroke="var(--tj-ink)"
            strokeOpacity={0.75}
            strokeWidth={WEIGHT[c.miles] / k}
            strokeDasharray={c.miles === 30 ? `${1.5 / k} ${1.5 / k}` : undefined}
            strokeLinejoin="round"
          />
        ))}
      </g>
      {!inset &&
        geo.contours.flatMap((c) =>
          c.labels.map(([x, y, angle], i) => (
            <text
              key={`${c.miles}-${i}`}
              x={x}
              y={y}
              dy="0.35em"
              textAnchor="middle"
              transform={`rotate(${angle} ${x} ${y})`}
              fill="var(--tj-ink)"
              stroke="#fbf5e6"
              strokeWidth={2.4 / k}
              paintOrder="stroke"
              className="font-[var(--tj-body)]"
              style={{ fontSize: 7.5 / k, fontStyle: 'italic', fontWeight: 600 }}
            >
              {c.miles} mi
            </text>
          )),
        )}
    </g>
  )
}

/** O9: miles to the nearest Trader Joe's, as contour lines; hatched beyond 120. */
export const contoursOverlay: AtlasOverlay = {
  id: 'contours',
  label: 'Distance contours',
  group: 'Store geography',
  z: 20,
  icon: (
    <svg aria-hidden width={14} height={12} viewBox="0 0 14 12" className="block shrink-0">
      <path d="M1 9 C4 3 9 3 13 7 M1 11 C5 6 9 6 13 10" fill="none" stroke="var(--tj-ink)" strokeWidth={1} />
    </svg>
  ),
  Draw,
  legend: () => (
    <>
      <li className="normal-case tracking-normal font-normal italic">Lines at 30 (dotted), 60, 120 and 240 miles from the nearest store</li>
      <li className="flex items-center gap-2">
        <svg aria-hidden width={16} height={10} className="block shrink-0 border border-[var(--tj-ink)]">
          <rect width={16} height={10} fill="url(#atlas-hatch-legend)" />
        </svg>
        <span>Over 120 miles away</span>
      </li>
    </>
  ),
}
