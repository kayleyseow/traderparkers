import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ATLAS_H as VIEW_H, ATLAS_W as VIEW_W, setBottomSlack } from './canvas'
import { milesBetween, toLngLat } from '../map/projection'
import { useJson } from './useJson'
import { tripLegs, useRoutes, type TripStop } from './overlays/routes'
import { setTripPlay } from './tripPlay'
import { CaptionShell } from './Tour'
import { StorePhoto } from './StorePhoto'
import type { AtlasApi, AtlasData } from './types'

const BASE = import.meta.env.BASE_URL
// Each leg is framed by its own size: short hops (Portland to Vancouver, WA)
// zoom right in so both stops read apart; long drives pull back.
const LEG_MAX_ZOOM = 24
const FLY_MS = 900
const HOLD_MS = 2200
// Jumping with Back/Next is a quick hop.
const JUMP_MS = 500
const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold'

type Caption = { kind: 'stop'; i: number; driving?: boolean } | { kind: 'end' }

/**
 * The view that fits points with room around them, in the part of the map
 * above the trip's bottom band (`reserve` = the band's share of the map's
 * height), so no stop lands under the card or the buttons.
 */
function fit(pts: [number, number][], max: number, reserve: number) {
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const free = Math.max(0.3, 1 - reserve)
  const zoom = Math.max(1, Math.min(max, VIEW_W / ((x1 - x0) * 1.5 || 1), (VIEW_H * free) / ((y1 - y0) * 1.5 || 1)))
  const viewH = VIEW_H / zoom
  // Center the points in the free upper part: shift the view's center down by half the band.
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + (viewH * reserve) / 2, zoom }
}

/**
 * M2: plays the bag road trip. The road draws itself leg by leg while the map
 * flies from stop to stop, with a caption at each and play/pause, back and
 * next buttons along the map's bottom; at the end it flies out to the whole
 * route. Touching the map pauses it (so you can look around); Stop or Escape
 * ends it.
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
  const [paused, setPaused] = useState(false)
  const [caption, setCaption] = useState<Caption | null>(null)
  // The bottom band's share of the map's height, measured by the panel.
  const reserveRef = useRef(0)
  const run = useRef(0)
  const timers = useRef<number[]>([])
  const frame = useRef(0)
  const at = useRef(0)
  const pausedRef = useRef(false)
  const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

  const clearTimers = () => {
    for (const t of timers.current) window.clearTimeout(t)
    timers.current = []
    cancelAnimationFrame(frame.current)
  }
  const wait = (ms: number) => new Promise<void>((done) => timers.current.push(window.setTimeout(done, ms)))
  const fly = (x: number, y: number, zoom: number, ms: number) => apiRef.current?.flyTo(x, y, zoom, reduce() ? 0 : ms)
  const frameOf = (i: number) => fit(i > 0 ? legs[i - 1] : (legs[0] ?? [trip!.stops[0].xy]), LEG_MAX_ZOOM, reserveRef.current)

  // Grows leg `leg` from 0 to 1 over `ms`.
  const draw = (leg: number, ms: number, alive: () => boolean) =>
    new Promise<void>((done) => {
      if (reduce()) {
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

  /**
   * Shows stop `i`. `drive` animates the leg into it (normal play); otherwise
   * the road is drawn up to it at once and the map hops there (Back/Next).
   * Then, unless paused, it holds and carries on to the next stop.
   */
  const go = (i: number, drive: boolean) => {
    if (!trip) return
    clearTimers()
    apiRef.current?.halt()
    const gen = ++run.current
    const alive = () => gen === run.current
    at.current = i
    setRunning(true)
    ;(async () => {
      const box = frameOf(i)
      if (drive && i > 0) {
        setCaption({ kind: 'stop', i: i - 1, driving: true })
        setTripPlay({ leg: i - 1, t: 0 })
        const ms = Math.max(FLY_MS, Math.min(1600, Math.max(700, (milesAt[i] - milesAt[i - 1]) * 1.2)))
        fly(box.x, box.y, box.zoom, ms)
        await draw(i - 1, ms, alive)
      } else {
        setTripPlay({ leg: i, t: 0 })
        fly(box.x, box.y, box.zoom, i === 0 && drive ? FLY_MS * 1.4 : JUMP_MS)
        await wait(reduce() ? 0 : i === 0 && drive ? FLY_MS * 1.4 : JUMP_MS)
      }
      if (!alive()) return
      setCaption({ kind: 'stop', i })
      if (pausedRef.current) return
      await wait(HOLD_MS)
      if (!alive() || pausedRef.current) return
      if (i + 1 < trip.stops.length) go(i + 1, true)
      else finish()
    })()
  }

  const finish = () => {
    if (!trip) return
    clearTimers()
    run.current++
    setTripPlay(null)
    setRunning(false)
    setPaused(false)
    pausedRef.current = false
    setCaption({ kind: 'end' })
    const all = fit(
      trip.stops.map((s) => s.xy),
      8,
      reserveRef.current,
    )
    fly(all.x, all.y, all.zoom, 1600)
  }

  const start = () => {
    if (!trip || legs.length !== trip.stops.length - 1) return
    pausedRef.current = false
    setPaused(false)
    go(0, true)
  }

  const stop = () => {
    run.current++
    clearTimers()
    apiRef.current?.halt()
    setTripPlay(null)
    setRunning(false)
    setPaused(false)
    pausedRef.current = false
    setCaption(null)
    setBottomSlack(0)
  }

  // Pausing mid-drive lands on the stop being driven to.
  const pause = () => {
    if (!running || pausedRef.current) return
    pausedRef.current = true
    setPaused(true)
    if (caption?.kind === 'stop' && caption.driving) go(at.current, false)
    else {
      clearTimers()
      run.current++
    }
  }
  const play = () => {
    if (!running) return start()
    pausedRef.current = false
    setPaused(false)
    if (at.current + 1 < (trip?.stops.length ?? 0)) go(at.current + 1, true)
    else finish()
  }
  const next = () => {
    if (!trip || !running) return
    if (at.current + 1 < trip.stops.length) go(at.current + 1, false)
    else finish()
  }
  const back = () => {
    if (!running) return
    go(Math.max(0, at.current - 1), false)
  }

  // Touching the map while it plays pauses it; Escape ends it. Its own
  // controls (data-tour-ui) don't count.
  const live = running || caption !== null
  const handlers = useRef({ pause, stop })
  handlers.current = { pause, stop }
  useEffect(() => {
    if (!live) return
    const onPointer = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('[data-tour-ui]')) return
      if (caption?.kind === 'end') return handlers.current.stop()
      handlers.current.pause()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handlers.current.stop()
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('wheel', onPointer, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('wheel', onPointer, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [live, caption?.kind])

  return {
    trip,
    milesAt,
    caption,
    running,
    paused,
    index: caption?.kind === 'stop' ? caption.i : null,
    start,
    stop,
    pause,
    play,
    next,
    back,
    reserveRef,
    active: live,
  }
}

/** The road trip's caption: the stop, the bags picked up there, and the miles so far. */
export function RoadTripCaption({
  data,
  trip,
  milesAt,
  caption,
  onStop,
  inline = false,
}: {
  data: AtlasData
  trip: { miles: number; stops: TripStop[] }
  milesAt: number[]
  caption: Caption
  onStop: () => void
  inline?: boolean
}) {
  const total = trip.stops.length
  const fmt = (m: number) => Math.round(m).toLocaleString('en-US')
  if (caption.kind === 'end') {
    const first = data.stores.get(trip.stops[0].store)
    const last = data.stores.get(trip.stops[total - 1].store)
    return (
      <CaptionShell inline={inline}>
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
    <CaptionShell inline={inline}>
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
            <Link to={`/encyclopedia/${b.id}`} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-2">
              <img src={`${BASE}bags/thumbs/${b.id}.webp`} alt="" className="h-12 w-9 shrink-0 object-contain drop-shadow-[0_1px_1px_rgba(42,31,20,0.35)]" />
              <span className="font-[var(--tj-body)] font-semibold text-sm leading-tight group-hover:text-[var(--tj-red)] underline-offset-2 group-hover:underline">
                {b.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </CaptionShell>
  )
}

const BTN =
  'h-9 min-w-9 px-2 flex items-center justify-center gap-1.5 border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] text-[var(--tj-ink)] shadow-[2px_2px_0_var(--tj-ink)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)] disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]'

/**
 * The road trip's bottom band: the stop card and the play/pause, back, next
 * and stop buttons, along the bottom of the map. It measures itself so the
 * trip frames every stop above it (and lets the map scroll up past its
 * bottom edge so Gulf-coast stops clear it). On a phone it sits under the map.
 */
export function RoadTripPanel({ data, trip }: { data: AtlasData; trip: ReturnType<typeof useRoadTrip> }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const svg = el.parentElement?.querySelector('svg[aria-label^="Map of US"]') as SVGSVGElement | null
      const over = window.matchMedia?.('(min-width: 640px)').matches ?? true
      const h = svg?.getBoundingClientRect().height ?? 0
      const reserve = over && h ? Math.min(0.6, (el.offsetHeight + 16) / h) : 0
      trip.reserveRef.current = reserve
      setBottomSlack(reserve)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  })
  if (!trip.trip || !trip.caption) return null
  const total = trip.trip.stops.length
  const i = trip.index ?? 0
  return (
    <div
      ref={ref}
      data-tour-ui
      className="mt-2 flex flex-col gap-2 sm:mt-0 sm:absolute sm:inset-x-3 sm:bottom-3 sm:z-20 sm:flex-row sm:items-end sm:justify-between pointer-events-none [&>*]:pointer-events-auto"
    >
      <RoadTripCaption data={data} trip={trip.trip} milesAt={trip.milesAt} caption={trip.caption} onStop={trip.stop} inline />
      {trip.running && (
        <div
          role="group"
          aria-label="Road trip controls"
          className="flex items-center gap-2 self-center sm:self-end border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] p-1.5"
        >
          <button type="button" onClick={trip.back} disabled={i <= 0} aria-label="Previous stop" className={BTN}>
            <svg aria-hidden viewBox="0 0 12 12" width={12} height={12} fill="currentColor"><path d="M2 1h1.6v10H2zM10.5 1.2v9.6L4 6z" /></svg>
          </button>
          <button type="button" onClick={trip.paused ? trip.play : trip.pause} aria-label={trip.paused ? 'Play the road trip' : 'Pause the road trip'} className={`${BTN} px-3`}>
            <svg aria-hidden viewBox="0 0 12 12" width={12} height={12} fill="currentColor">{trip.paused ? <path d="M3 1.2l7.5 4.8L3 10.8z" /> : <path d="M2.5 1.5h2.4v9H2.5zM7.1 1.5h2.4v9H7.1z" />}</svg>
            <span className={SMALL_CAPS}>{trip.paused ? 'Play' : 'Pause'}</span>
          </button>
          <button type="button" onClick={trip.next} aria-label={i + 1 >= total ? 'Finish the trip' : 'Next stop'} className={BTN}>
            <svg aria-hidden viewBox="0 0 12 12" width={12} height={12} fill="currentColor"><path d="M8.4 1H10v10H8.4zM1.5 1.2v9.6L8 6z" /></svg>
          </button>
          <span className={`${SMALL_CAPS} px-1 tabular-nums`} aria-live="polite">
            {i + 1}/{total}
          </span>
          <button type="button" onClick={trip.stop} aria-label="Stop the road trip" className={BTN}>
            <svg aria-hidden viewBox="0 0 12 12" width={11} height={11} fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M2 2l8 8M10 2l-8 8" /></svg>
          </button>
        </div>
      )}
    </div>
  )
}
