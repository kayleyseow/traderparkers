import { useGeo } from '../useGeo'
import type { AtlasOverlay, DrawContext } from '../types'

function Draw({ data, scale, zoom, inset, openStore, activeStore }: DrawContext) {
  const geo = useGeo()
  if (!geo) return null
  const k = scale * zoom
  const clip = inset ? 'atlas-land-t-inset' : 'atlas-land-t'
  return (
    <g>
      <clipPath id={clip}>
        <path d={data.map.nation} />
      </clipPath>
      <g clipPath={`url(#${clip})`} aria-hidden>
        {Object.entries(geo.territories).map(([n, d]) => {
          const st = data.stores.get(n)
          // A click or tap opens the cell's store card (the stores layer, drawn above, still gets its own clicks).
          return (
            <path
              key={n}
              d={d}
              fill="transparent"
              stroke="var(--tj-ink)"
              strokeOpacity={0.55}
              strokeWidth={0.55 / k}
              className={`hover:fill-[rgba(251,245,230,0.45)] ${st ? 'cursor-pointer' : ''}`}
              onClick={
                st
                  ? (e) => {
                      e.stopPropagation()
                      openStore(n, e)
                    }
                  : undefined
              }
            />
          )
        })}
        {/* The open store's cell, outlined boldly so the store and its area read together. */}
        {activeStore && geo.territories[activeStore] && (
          <path
            d={geo.territories[activeStore]}
            fill="rgba(251,245,230,0.55)"
            stroke="var(--tj-red)"
            strokeWidth={2 / k}
            strokeLinejoin="round"
            className="pointer-events-none"
          />
        )}
      </g>
    </g>
  )
}

/** O8: every spot belongs to its nearest store (Voronoi cells). */
export const territoriesOverlay: AtlasOverlay = {
  id: 'territories',
  label: 'Store territories',
  group: 'Store geography',
  z: 15,
  icon: (
    <svg aria-hidden width={14} height={12} viewBox="0 0 14 12" className="block shrink-0">
      <path d="M1 4 L6 1 L12 3 L13 9 L7 11 L2 9 Z M6 1 L7 6 L12 3 M7 6 L7 11 M7 6 L2 9" fill="none" stroke="var(--tj-ink)" strokeWidth={0.9} />
    </svg>
  ),
  Draw,
  legend: () => <li className="normal-case tracking-normal font-normal italic">Each cell is the area closer to its store than to any other. Click one for its store.</li>,
}
