import { forwardRef } from 'react'
import type { View } from '../map/geometry'
import { ATLAS_W as VIEW_W } from './canvas'
import { milesBetween, toLngLat } from '../map/projection'
import { fmtMi, legs, type RulerPoints } from './tools/ruler'

const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold'
const NICE = [5, 10, 25, 50, 100, 200, 250, 500, 1000]

/**
 * T6 and T5: a strip under the map with an engraved scale bar for the
 * current zoom, the coordinates under the pointer, and the ruler switch.
 */
const ToolsBar = forwardRef<HTMLSpanElement, {
  view: View
  mapPx: number
  ruler: RulerPoints | null
  setRuler: (p: RulerPoints | null) => void
  touring: boolean
  onTour: () => void
  tripPlaying: boolean
  onTrip: () => void
  storeTourPlaying: boolean
  onStoreTour: () => void
}>(function ToolsBar({ view, mapPx, ruler, setRuler, touring, onTour, tripPlaying, onTrip, storeTourPlaying, onStoreTour }, readoutRef) {
  // Miles per map unit near the middle of the view (Albers is close to true scale across the lower 48).
  const cx = view.x + view.w / 2
  const cy = view.y + view.h / 2
  const a = toLngLat(cx - 10, cy)
  const b = toLngLat(cx + 10, cy)
  const milesPerUnit = a && b ? milesBetween(a, b) / 20 : 3.05
  const pxPerMile = mapPx / view.w / milesPerUnit
  const miles = NICE.reduce((best, m) => (Math.abs(m * pxPerMile - 110) < Math.abs(best * pxPerMile - 110) ? m : best), NICE[0])
  const barPx = miles * pxPerMile
  const total = ruler && ruler.length > 1 ? legs(ruler).reduce((x, y) => x + y, 0) : 0
  const zoom = VIEW_W / view.w
  return (
    <div className={`mt-2 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 ${SMALL_CAPS}`}>
      <div className="flex items-center gap-2" aria-label={`Scale: this bar is ${miles} miles`}>
        <svg aria-hidden width={barPx + 2} height={14} className="block">
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={1 + (i * barPx) / 4} y={4} width={barPx / 4} height={5} fill={i % 2 ? '#fbf5e6' : 'var(--tj-ink)'} stroke="var(--tj-ink)" strokeWidth={0.8} />
          ))}
        </svg>
        <span>
          {miles} mi{zoom > 1.01 ? ` · ${zoom.toFixed(1)}×` : ''}
        </span>
      </div>
      <span className="hidden sm:inline normal-case tracking-normal font-normal italic opacity-70">Albers equal-area projection</span>
      <span ref={readoutRef} aria-hidden className="hidden md:inline tabular-nums min-w-[11.5rem] text-right" />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {ruler && (
          <span className="normal-case tracking-normal font-normal" aria-live="polite">
            {ruler.length < 2 ? 'Click the map to place points' : `${fmtMi(total)} mi`}
          </span>
        )}
        {ruler && ruler.length > 0 && (
          <button type="button" onClick={() => setRuler([])} className="underline underline-offset-2 hover:text-[var(--tj-red)]">
            Clear
          </button>
        )}
        <button
          type="button"
          data-tour-ui
          onClick={onTour}
          className={`h-7 px-2.5 border-2 border-[var(--tj-ink)] shadow-[2px_2px_0_var(--tj-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] ${touring ? 'bg-[var(--tj-ink)] text-[var(--tj-cream)]' : 'bg-[var(--tj-cream)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)]'}`}
        >
          {touring ? '■ Stop tour' : '▶ Tour the bags'}
        </button>
        <button
          type="button"
          data-tour-ui
          onClick={onTrip}
          aria-label={tripPlaying ? 'Stop the road trip' : 'Play the road trip'}
          className={`h-7 px-2.5 border-2 border-[var(--tj-ink)] shadow-[2px_2px_0_var(--tj-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] ${tripPlaying ? 'bg-[var(--tj-ink)] text-[var(--tj-cream)]' : 'bg-[var(--tj-cream)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)]'}`}
        >
          {tripPlaying ? (
            '■ Stop trip'
          ) : (
            <>
              ▶ <span className="hidden sm:inline">Play the </span>
              <span className="sm:hidden">Road</span>
              <span className="hidden sm:inline">road</span> trip
            </>
          )}
        </button>
        <button
          type="button"
          data-tour-ui
          onClick={onStoreTour}
          aria-label={storeTourPlaying ? 'Stop the every-store tour' : 'Play the every-store tour'}
          className={`h-7 px-2.5 border-2 border-[var(--tj-ink)] shadow-[2px_2px_0_var(--tj-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] ${storeTourPlaying ? 'bg-[var(--tj-ink)] text-[var(--tj-cream)]' : 'bg-[var(--tj-cream)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)]'}`}
        >
          {storeTourPlaying ? (
            <>
              ■ Stop <span className="hidden sm:inline">store </span>tour
            </>
          ) : (
            <>
              ▶ <span className="hidden sm:inline">Every-store</span>
              <span className="sm:hidden">Store</span> tour
            </>
          )}
        </button>
        <button
          type="button"
          aria-pressed={Boolean(ruler)}
          onClick={() => setRuler(ruler ? null : [])}
          className={`h-7 px-2.5 border-2 border-[var(--tj-ink)] shadow-[2px_2px_0_var(--tj-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] ${ruler ? 'bg-[var(--tj-ink)] text-[var(--tj-cream)]' : 'bg-[var(--tj-cream)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)]'}`}
        >
          {ruler ? 'Done measuring' : 'Ruler'}
        </button>
      </div>
    </div>
  )
})

export default ToolsBar
