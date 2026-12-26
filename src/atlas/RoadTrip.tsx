import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ATLAS_H as VIEW_H, ATLAS_W as VIEW_W } from './canvas'
import { milesBetween, toLngLat } from '../map/projection'
import { useJson } from './useJson'
import { tripLegs, useRoutes, type TripStop } from './overlays/routes'
import { setTripPlay } from './tripPlay'
import { CaptionShell, useEndOnInteraction } from './Tour'
import { StorePhoto } from './StorePhoto'
import type { AtlasApi, AtlasData } from './types'

const BASE = import.meta.env.BASE_URL
// Close enough to see the stop and the streets of its town.
const STOP_ZOOM = 4
const FLY_MS = 1000
const HOLD_MS = 4200
const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold'

type Caption = { kind: 'stop'; i: number; driving?: boolean } | { kind: 'end' }

/** A box's center and the zoom that fits it (with room around it), capped at `max`. */
function fit(pts: [number, number][], max: number) {
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const zoom = Math.max(1, Math.min(max, VIEW_W / ((x1 - x0) * 1.5 || 1), VIEW_H / ((y1 - y0) * 1.5 || 1)))
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, zoom }
}

/**
 * M2: plays the bag road trip. The road draws itself leg by leg while the map
 * flies from stop to stop, with a caption at each; at the end it flies out to
 * the whole route. Starts only from its button; any click, key or scroll
 * outside its own controls stops it and leaves the map where it is.
 */
export function useRoadTrip(apiRef: React.RefObject<AtlasApi | null>) {
  const routes = useRoutes()
  const coords = useJson<Record<string, [number, number]>>('store-coords.json')
  const trip = routes?.bagTrip
  const legs = useMemo(() => (trip ? tripLegs(trip) : []), [trip])
  // Miles driven by each stop, great-circle.
  const milesAt = useMemo(() => {
    if (!trip) return []
    const ll = trip.stops.map((s) => coords?.[s.store] ?? toLngLat(s.xy[0], s.xy[1]))
    const out = [0]
    for (let i = 1; i < ll.length; i++) {
      const a = ll[i - 1]
      const b = ll[i]
      out.push(out[i - 1] + (a && b ? milesBetween(a, b) : 0))
    }
    return out
  }, [trip, coords])

  const [running, setRunning] = useState(false)
  const [caption, setCaption] = useState<Caption | null>(null)
  const run = useRef(0)
  const timers = useRef<number[]>([])
  const frame = useRef(0)

  const clearTimers = () => {
    for (const t of timers.current) window.clearTimeout(t)
    timers.current = []
    cancelAnimationFrame(frame.current)
  }

  const stop = () => {
    run.current++
    clearTimers()
    apiRef.current?.halt()
    setTripPlay(null)
    setRunning(false)
    setCaption(null)
  }

  const start = () => {
    if (!trip || legs.length !== trip.stops.length - 1) return
    clearTimers()
    const gen = ++run.current
    const alive = () => gen === run.current
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const wait = (ms: number) => new Promise<void>((done) => timers.current.push(window.setTimeout(done, ms)))
    // Grows leg `leg` from 0 to 1 over `ms`.
    const draw = (leg: number, ms: number) =>
      new Promise<void>((done) => {
        if (reduce) {
          setTripPlay({ leg: leg + 1, t: 0 })
          return done()
        }
        const t0 = performance.now()
        const step = (now: number) => {
          if (!alive()) return done()
          const t = Math.min(1, (now - t0) / ms)
          setTripPlay(t < 1 ? { leg, t: 1 - (1 - t) ** 2 } : { leg: leg + 1, t: 0 })
          if (t < 1) frame.current = requestAnimationFrame(step)
          else done()
        }
        frame.current = requestAnimationFrame(step)
      })
    const fly = (x: number, y: number, zoom: number, ms: number) => apiRef.current?.flyTo(x, y, zoom, reduce ? 0 : ms)

    setRunning(true)
    setCaption(null)
    setTripPlay({ leg: 0, t: 0 })
    ;(async () => {
      const stops = trip.stops
      for (let i = 0; i < stops.length; i++) {
        const s = stops[i]
        if (i > 0) {
          setCaption({ kind: 'stop', i: i - 1, driving: true })
          // Pull back far enough to see the whole leg, drawing it on the way; then drop in on the stop.
          const leg = legs[i - 1]
          const box = fit(leg, STOP_ZOOM)
          const ms = Math.min(2400, Math.max(1100, (milesAt[i] - milesAt[i - 1]) * 2.2))
          if (box.zoom >= STOP_ZOOM - 0.01) {
            fly(s.xy[0], s.xy[1], STOP_ZOOM, ms)
            await draw(i - 1, ms)
          } else {
            fly(box.x, box.y, box.zoom, FLY_MS)
            await draw(i - 1, Math.max(ms, FLY_MS))
            if (!alive()) return
            fly(s.xy[0], s.xy[1], STOP_ZOOM, FLY_MS)
            await wait(reduce ? 0 : FLY_MS)
          }
        } else {
          fly(s.xy[0], s.xy[1], STOP_ZOOM, FLY_MS * 1.4)
          await wait(reduce ? 0 : FLY_MS * 1.4)
        }
        if (!alive()) return
        setCaption({ kind: 'stop', i })
        await wait(HOLD_MS)
        if (!alive()) return
      }
      setTripPlay(null)
      setRunning(false)
      setCaption({ kind: 'end' })
      const all = fit(stops.map((s) => s.xy), 8)
      fly(all.x, all.y, all.zoom, 1600)
    })()
  }

  // Any real interaction ends the trip, or puts away the closing caption.
  useEndOnInteraction(running || caption !== null, stop)

  return { trip, milesAt, caption, running, start, stop, active: running || caption !== null }
}

/** The road trip's caption: the stop, the bags picked up there, and the miles so far. */
export function RoadTripCaption({
  data,
  trip,
  milesAt,
  caption,
  onStop,
}: {
  data: AtlasData
  trip: { miles: number; stops: TripStop[] }
  milesAt: number[]
  caption: Caption
  onStop: () => void
}) {
  const total = trip.stops.length
  const fmt = (m: number) => Math.round(m).toLocaleString('en-US')
  if (caption.kind === 'end') {
    const first = data.stores.get(trip.stops[0].store)
    const last = data.stores.get(trip.stops[total - 1].store)
    return (
      <CaptionShell>
        <p className={`${SMALL_CAPS} text-[0.55rem] opacity-60`}>The whole trip</p>
        <p className="text-[var(--tj-red)] text-2xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
          {fmt(milesAt[total - 1] || trip.miles)} miles
        </p>
        <p className="mt-1 font-[var(--tj-body)] text-[0.8rem] leading-snug">
          {total} stops, one for each of the {trip.stops.reduce((n, s) => n + s.bags.length, 0)} bags you can still buy
          {first && last ? `, ${first.city}, ${first.state} to ${last.city}, ${last.state}` : ''}. As the crow flies; driving is longer.
        </p>
        <div className={`mt-2 flex justify-end ${SMALL_CAPS}`}>
          <button type="button" onClick={onStop} className="underline underline-offset-4 hover:text-[var(--tj-red)]">
            Close
          </button>
        </div>
      </CaptionShell>
    )
  }
  const s = trip.stops[caption.i]
  const st = data.stores.get(s.store)
  const bags = s.bags.map((id) => data.byId.get(id)).filter((b) => b !== undefined)
  return (
    <CaptionShell>
      <div className="flex items-baseline justify-between gap-2">
        <p className={`${SMALL_CAPS} text-[0.55rem] opacity-60`}>
          Stop {caption.i + 1} of {total}{caption.driving ? " · back on the road" : ""}
        </p>
        <p className={`${SMALL_CAPS} text-[0.55rem] opacity-60 tabular-nums`}>{fmt(milesAt[caption.i] ?? 0)} mi so far</p>
      </div>
      <p className="text-[var(--tj-red)] text-2xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
        {st?.name ?? s.state}
      </p>
      {st && (
        <p className="mt-0.5 font-[var(--tj-body)] text-[0.8rem] leading-snug">
          {st.city}, {st.state} · Store #{st.storeNumber}
        </p>
      )}
      {st && <StorePhoto store={st} className="mt-2" imgClassName="aspect-[5/2]" />}
      <p className={`mt-2 ${SMALL_CAPS} text-[0.55rem] opacity-60`}>Pick up</p>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1.5">
        {bags.map((b) => (
          <li key={b.id}>
            <Link to={`/encyclopedia/${b.id}`} className="group flex items-center gap-2">
              <img src={`${BASE}bags/thumbs/${b.id}.webp`} alt="" className="h-12 w-9 shrink-0 object-contain drop-shadow-[0_1px_1px_rgba(42,31,20,0.35)]" />
              <span className="font-[var(--tj-body)] font-semibold text-sm leading-tight group-hover:text-[var(--tj-red)] underline-offset-2 group-hover:underline">
                {b.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className={`mt-2 flex justify-end ${SMALL_CAPS}`}>
        <button type="button" onClick={onStop} className="underline underline-offset-4 hover:text-[var(--tj-red)]">
          Stop road trip
        </button>
      </div>
    </CaptionShell>
  )
}
