import type { MapData, View } from '../map/geometry'
import { ATLAS_H, ATLAS_W } from './canvas'

// Shows once the map is zoomed past this.
export const LOCATOR_ZOOM = 1.3

/**
 * A small whole-US map in the corner of the zoomed atlas, with a red box for
 * the part on screen. Clicking it flies the main map there. Hidden at the
 * whole-map view, where it would just repeat the map.
 */
export default function Locator({ map, view, onGo }: { map: MapData; view: View; onGo: (x: number, y: number) => void }) {
  const zoom = ATLAS_W / view.w
  const shown = zoom > LOCATOR_ZOOM
  return (
    <div
      aria-hidden
      className={`absolute right-2 bottom-2 z-10 w-[clamp(84px,18%,150px)] border-2 border-[var(--tj-ink)] bg-[#fbf5e6]/95 shadow-[2px_2px_0_var(--tj-ink)] transition-opacity duration-300 ${shown ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      style={{ visibility: shown ? undefined : 'hidden' }}
      title="Click to move the map there"
    >
      <svg
        viewBox={`0 0 ${ATLAS_W} ${ATLAS_H}`}
        className="block w-full h-auto cursor-pointer"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          onGo(((e.clientX - r.left) / r.width) * ATLAS_W, ((e.clientY - r.top) / r.height) * ATLAS_H)
        }}
      >
        <path d={map.nation} fill="#e8dcc0" stroke="var(--tj-ink)" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <rect
          x={view.x}
          y={view.y}
          width={view.w}
          height={view.h}
          fill="var(--tj-red)"
          fillOpacity={0.18}
          stroke="var(--tj-red)"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}
