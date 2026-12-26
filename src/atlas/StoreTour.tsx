import { memo, useMemo } from 'react'
import { ATLAS_W as VIEW_W } from './canvas'
import { ToteMarker, tourHead, useRoutes, useStoreTourPoints } from './overlays/routes'
import { soloZoom, useStoreGroups, type Cluster } from './overlays/stores'
import { ATLAS_MAX_ZOOM } from './useZoom'
import { storeTourPlay } from './tripPlay'
import { CaptionShell } from './Tour'
import { SMALL_CAPS, TripPanel, fit, useMilesAt, useTrip, type Caption, type Pt, type TripRoute } from './RoadTrip'
import type { AtlasApi, AtlasData, DrawContext } from './types'

// Pace at 1×: a hop across town takes about a fifth of a second, a long
// interstate leg up to 0.8 s, with a blink at each store. 671 stores take
// about three and a half minutes.
const DRIVE_BASE_MS = 130
const DRIVE_PER_SQRT_MI = 35
const DRIVE_MAX_MS = 800
const HOLD_MS = 30
const FIRST_HOLD_MS = 900
// The camera frames the stop and the next several, out to about 90 miles of
// road, at metro scale (Los Angeles fills about a screen at 20×) unless the
// stores need it closer to stand apart.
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
 * leave the comfortable middle of the view, the view is zoomed far out from
 * them (after a long jump), or they'd still be lumped into a numbered
 * cluster. So in a metro it settles at a zoom where the stores stand apart
 * as their own dots, with their towns named, and holds while they tick off;
 * on a long jump it pulls back to show both ends.
 *
 * `solo[i]` is the zoom at which stop i is its own dot on the Stores layer.
 */
function lookAhead(points: Pt[], solo: number[]): TripRoute['camera'] {
  return (i, { drive, ms, reserve, view, speed }) => {
    let ids: number[] = drive && i > 0 ? [i - 1, i] : [i]
    let road = 0
    for (let j = i + 1; j < points.length && j <= i + LOOK_STOPS; j++) {
      road += dist(points[j - 1], points[j])
      if (road > LOOK_UNITS) break
      ids.push(j)
    }
    // How close the stops ahead need the map (the one just left is done with);
    // a hair past the grouping level, so a flight landing a rounding short still splits them.
    const need = (js: number[]) => Math.min(ATLAS_MAX_ZOOM, Math.max(1, ...js.filter((j) => j >= i).map((j) => solo[j] * 1.02)))
    const zoom = view ? VIEW_W / view.w : 1
    // Never pull back within a metro just to re-center; only a wider window does that.
    const frame = (js: number[]) => fit(js.map((j) => points[j]), Math.min(ATLAS_MAX_ZOOM, Math.max(MAX_ZOOM, need(js), zoom)), reserve)
    let target = frame(ids)
    // Too spread out to show these stores apart: look less far ahead, and
    // at worst let the stop just left go off the edge.
    while (target.zoom < need(ids) && ids.length > 1) {
      ids = ids.length > 2 || ids[0] === i ? ids.slice(0, -1) : [i]
      target = frame(ids)
    }
    if (view) {
      const free = view.h * (1 - reserve)
      const inside = ids.every((j) => {
        const [x, y] = points[j]
        return x > view.x + view.w * COMFORT && x < view.x + view.w * (1 - COMFORT) && y > view.y + free * COMFORT && y < view.y + free * (1 - COMFORT)
      })
      if (inside && zoom * TOO_FAR_OUT >= target.zoom && zoom >= need(ids) / 1.02) return null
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
  const solo = useMemo(() => {
    const z = data ? soloZoom(data) : null
    return order.map((n) => z?.get(n) ?? 1)
  }, [data, order])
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
      camera: lookAhead(points, solo),
      endMaxZoom: 8,
    }
  }, [points, milesAt, solo])
  const trip = useTrip(apiRef, route)
  return {
    ...trip,
    order,
    milesAt,
    miles: routes?.allStores.miles ?? 0,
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

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * The stores already visited, ticked off: a red center on a store's dot, or
 * a red ring round a cluster once all its stores are done. Redrawn only when
 * the tour reaches a new stop (or the grouping changes), not every frame.
 */
const VisitedMarks = memo(function VisitedMarks({ groups, done, k }: { groups: Cluster[]; done: Set<string>; k: number }) {
  return (
    <g className="pointer-events-none" aria-hidden>
      {groups.map((g) => {
        if (!g.stores.every((n) => done.has(n))) return null
        if (g.stores.length === 1) return <circle key={g.stores[0]} cx={g.x} cy={g.y} r={1.4 / k} fill="var(--tj-red)" />
        const r = (5.5 + Math.log2(g.stores.length) * 1.7 + 1.2) / k
        return <circle key={g.stores[0]} cx={g.x} cy={g.y} r={r} fill="none" stroke="var(--tj-red)" strokeWidth={1.3 / k} />
      })}
    </g>
  )
})

/**
 * Drawn over the map while the every-store tour plays: visited stores
 * ticked off, a glow on the store (or cluster) it's heading for from the
 * moment the leg starts, brightening as it arrives, and the tote riding the
 * head of the line. All of it follows the same progress the line draws from.
 */
export function StoreTourMarks({ data, scale, zoom, unitPx, layers }: DrawContext) {
  const play = storeTourPlay.use()
  const { order, points } = useStoreTourPoints(data)
  const groups = useStoreGroups(data, scale, zoom)
  const groupOf = useMemo(() => {
    const m = new Map<string, Cluster>()
    for (const g of groups) for (const n of g.stores) m.set(n, g)
    return m
  }, [groups])
  const target = play?.target ?? null
  const done = useMemo(() => new Set(order.slice(0, target ?? 0)), [order, target])
  if (!play || target === null || !points[target]) return null
  const k = scale * zoom
  const px = unitPx * zoom
  const still = reduceMotion()
  const head = tourHead(points, play)
  // Halfway bright when the leg sets off, full on arrival.
  const glow = play.leg < target ? 0.45 + 0.55 * play.t : 1
  const g = layers.has('stores') ? groupOf.get(order[target]) : undefined
  const [gx, gy] = g ? [g.x, g.y] : points[target]
  const core = g && g.stores.length > 1 ? 5.5 + Math.log2(g.stores.length) * 1.7 : 2.8
  return (
    <g>
      {layers.has('stores') && <VisitedMarks groups={groups} done={done} k={k} />}
      <g className="pointer-events-none" aria-hidden data-tour-target={order[target]}>
        <circle cx={gx} cy={gy} r={(core + 9) / k} fill="#f0a81c" opacity={0.35 * glow} />
        <g opacity={glow}>
          <circle cx={gx} cy={gy} r={(core + 3.5) / k} fill="none" stroke="var(--tj-ink)" strokeWidth={3.6 / k} />
          <circle cx={gx} cy={gy} r={(core + 3.5) / k} fill="none" stroke="#f0a81c" strokeWidth={2 / k} />
        </g>
        {play.paused && !still && (
          <circle cx={gx} cy={gy} r={(core + 3.5) / k} fill="none" stroke="#f0a81c" strokeWidth={1.6 / k}>
            <animate attributeName="r" values={`${(core + 3.5) / k};${(core + 14) / k}`} dur="1.6s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.8;0" dur="1.6s" repeatCount="indefinite" />
          </circle>
        )}
      </g>
      {head && <ToteMarker x={head.at[0]} y={head.at[1]} dir={head.dir} k={px} idle={Boolean(play.paused)} still={still} />}
    </g>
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
