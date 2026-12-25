import type { EncyclopediaBag } from '../types'
import { CITY_POINTS } from './geometry'

/**
 * A double ring on each city a city bag is named for; dashed when retired.
 * `scale` > 1 draws the copy inside the Northeast inset (not focusable);
 * `zoom` keeps the rings the same size on screen as the map zooms.
 */
export function CityRings({
  scale,
  zoom,
  encyclopediaById,
  hidden = false,
  onOpen,
}: {
  scale: number
  zoom: number
  encyclopediaById: Map<string, EncyclopediaBag>
  /** Invisible until the map's intro has played. */
  hidden?: boolean
  onOpen: (entryId: string) => void
}) {
  const inset = scale !== 1
  const r = 6.5 / scale / zoom
  return (
    <g>
      {Object.entries(CITY_POINTS).map(([id, [x, y]]) => {
        const entry = encyclopediaById.get(id)
        if (!entry) return null
        const dash = entry.retired ? `${2.2 / scale / zoom} ${1.6 / scale / zoom}` : undefined
        const label = `${entry.name} city bag${entry.retired ? ' (retired)' : ''}${entry.year ? `, ${entry.year}` : ''}`
        return (
          <g
            key={`city-${id}`}
            role={inset ? undefined : 'link'}
            tabIndex={inset ? -1 : 0}
            aria-label={inset ? undefined : `${label}. Open its encyclopedia page.`}
            aria-hidden={inset ? true : undefined}
            className="cursor-pointer outline-none group/city"
            onClick={(e) => {
              e.stopPropagation()
              onOpen(id)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onOpen(id)
              }
            }}
            style={hidden ? { opacity: 0 } : undefined}
          >
            <title>{label}</title>
            <circle cx={x} cy={y} r={r} fill="rgba(251,245,230,0.18)" stroke="var(--tj-ink)" strokeWidth={3 / scale / zoom} strokeDasharray={dash} />
            <circle
              cx={x}
              cy={y}
              r={r}
              fill="none"
              stroke="#fbf5e6"
              strokeWidth={1.4 / scale / zoom}
              strokeDasharray={dash}
              className="group-hover/city:stroke-[var(--tj-red)] group-focus-visible/city:stroke-[var(--tj-red)]"
            />
          </g>
        )
      })}
    </g>
  )
}
