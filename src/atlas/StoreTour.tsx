import { useMemo } from 'react'
import { ATLAS_W as VIEW_W } from './canvas'
import { useRoutes, useStoreTourPoints } from './overlays/routes'
import { storeTourPlay } from './tripPlay'
import { CaptionShell } from './Tour'
import { SMALL_CAPS, TripPanel, fit, useMilesAt, useTrip, type Caption, type Pt, type TripRoute } from './RoadTrip'
import type { AtlasApi, AtlasData } from './types'

// Pace at 1×: a hop across town takes about a fifth of a second, a long
// interstate leg up to 0.8 s, with a blink at each store. 671 stores take
// about three and a half minutes.
const DRIVE_BASE_MS = 130
const DRIVE_PER_SQRT_MI = 35
const DRIVE_MAX_MS = 800
const HOLD_MS = 30
const FIRST_HOLD_MS = 900
// The camera frames the stop and the next several, out to about 90 miles of
// road, no closer than metro scale (Los Angeles fills about a screen at 20×).
const MAX_ZOOM = 22
const LOOK_STOPS = 8
const LOOK_UNITS = 30
// It stays put while those stops are inside the middle of the view (this
// far in from each edge) and it isn't zoomed far out from them.
const COMFORT = 0.15
const TOO_FAR_OUT = 2.5
// A move to follow the stops through a metro glides over this long.
const GLIDE_MS = 650

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

/**
 * The every-store tour's camera: it frames the stop it's driving to (and the
 * one it left) plus the next few stops nearby, and only moves when those
 * leave the comfortable middle of the view or the view is zoomed far out
 * from them (after a long jump). So in a metro it sits still at city scale
 * while the stores tick off, and on a long jump it pulls back to show both
 * ends.
 */
function lookAhead(points: Pt[]): TripRoute['camera'] {
  return (i, { drive, ms, reserve, view, speed }) => {
    const win: Pt[] = drive && i > 0 ? [points[i - 1], points[i]] : [points[i]]
    let road = 0
    for (let j = i + 1; j < points.length && j <= i + LOOK_STOPS; j++) {
      road += dist(points[j - 1], points[j])
      if (road > LOOK_UNITS) break
      win.push(points[j])
    }
    const target = fit(win, MAX_ZOOM, reserve)
    if (view) {
      const zoom = VIEW_W / view.w
      const free = view.h * (1 - reserve)
      const inside = win.every(
        ([x, y]) =>
          x > view.x + view.w * COMFORT &&
          x < view.x + view.w * (1 - COMFORT) &&
          y > view.y + free * COMFORT &&
          y < view.y + free * (1 - COMFORT),
      )
      if (inside && zoom * TOO_FAR_OUT >= target.zoom) return null
    }
    // A long leg is followed over the whole drive; a short one glides.
    return { ...target, ms: Math.max(ms, Math.max(220, GLIDE_MS / speed)) }
  }
}

/** M3: a quick tour of every store, in the near-shortest round trip's order. */
export function useStoreTour(apiRef: React.RefObject<AtlasApi | null>, data: AtlasData | null) {
  const routes = useRoutes()
  const { order, points } = useStoreTourPoints(data)
  const milesAt = useMilesAt(order, points)
  const route = useMemo<TripRoute | null>(() => {
    if (points.length < 2 || milesAt.length !== points.length) return null
    const driveMs = (i: number) => Math.min(DRIVE_MAX_MS, DRIVE_BASE_MS + DRIVE_PER_SQRT_MI * Math.sqrt(Math.max(0, milesAt[i] - milesAt[i - 1])))
    return {
      points,
      milesAt,
      play: storeTourPlay,
      driveMs,
      holdMs: (i) => (i === 0 ? FIRST_HOLD_MS : HOLD_MS),
      // With reduced motion the stores still tick by at the same pace, just without the drawing.
      reducedMs: driveMs,
      camera: lookAhead(points),
      endMaxZoom: 8,
    }
  }, [points, milesAt])
  const trip = useTrip(apiRef, route)
  const index = trip.index
  return {
    ...trip,
    order,
    milesAt,
    miles: routes?.allStores.miles ?? 0,
    /** The store the tour is at (or just left, while driving). */
    store: index !== null ? order[index] : undefined,
  }
}

export type StoreTour = ReturnType<typeof useStoreTour>

/** The tour's card: which stop, the store, its town, and the miles so far. Fixed in size so it doesn't jump as stores tick by. */
function StoreTourCaption({ data, tour, caption }: { data: AtlasData; tour: StoreTour; caption: Caption }) {
  const total = tour.total
  const fmt = (m: number) => Math.round(m).toLocaleString('en-US')
  if (caption.kind === 'end') {
    const first = data.stores.get(tour.order[0])
    return (
      <CaptionShell inline>
        <p className={`${SMALL_CAPS} text-[0.55rem] opacity-60`}>The whole tour</p>
        <p className="text-[var(--tj-red)] text-2xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
          {fmt(tour.miles)} miles
        </p>
        <p className="mt-1 font-[var(--tj-body)] text-[0.8rem] leading-snug">
          All {total} stores in one round trip{first ? `, from ${first.city}, ${first.state} and back` : ''}. As the crow flies; driving is longer.
        </p>
        <div className={`mt-2 flex justify-end ${SMALL_CAPS}`}>
          <button type="button" onClick={tour.stop} className="underline underline-offset-4 hover:text-[var(--tj-red)]">
            Close
          </button>
        </div>
      </CaptionShell>
    )
  }
  const n = tour.order[caption.i]
  const st = data.stores.get(n)
  return (
    <CaptionShell inline>
      <div className="flex items-baseline justify-between gap-2">
        <p className={`${SMALL_CAPS} text-[0.55rem] opacity-60 tabular-nums`}>
          Stop {caption.i + 1} of {total}
        </p>
        <p className={`${SMALL_CAPS} text-[0.55rem] opacity-60 tabular-nums`}>{fmt(tour.milesAt[caption.i] ?? 0)} mi so far</p>
      </div>
      <p className="truncate text-[var(--tj-red)] text-2xl leading-tight" style={{ fontFamily: 'var(--tj-script)' }}>
        {st?.name ?? `Store #${n}`}
      </p>
      <p className="truncate font-[var(--tj-body)] text-[0.8rem] leading-snug">
        {st ? `${st.city}, ${st.state} · ` : ''}Store #{n}
      </p>
    </CaptionShell>
  )
}

/** The every-store tour's bottom band, with a speed button. */
export function StoreTourPanel({ data, tour }: { data: AtlasData; tour: StoreTour }) {
  if (!tour.caption) return null
  return (
    <TripPanel trip={tour} noun="store tour" speeds>
      <StoreTourCaption data={data} tour={tour} caption={tour.caption} />
    </TripPanel>
  )
}
