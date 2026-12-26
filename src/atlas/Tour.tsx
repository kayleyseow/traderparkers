import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { regionBoxes } from '../map/geometry'
import { ATLAS_H as VIEW_H, ATLAS_W as VIEW_W } from './canvas'
import type { EncyclopediaBag } from '../types'
import type { AtlasApi, AtlasData } from './types'

const BASE = import.meta.env.BASE_URL
const FLY_MS = 1100
const HOLD_MS = 3800

type Stop = { id: string; name: string; x: number; y: number; zoom: number; bags: EncyclopediaBag[] }

/** Every state with a bag, west to east, with a zoom that frames it. */
function stopsFor(d: AtlasData): Stop[] {
  const boxes = regionBoxes(d.map)
  return d.map.regions
    .filter((r) => (d.bagsByRegion.get(r.id)?.length ?? 0) > 0)
    .map((r) => {
      const b = boxes.get(r.id) ?? { w: 60, h: 60 }
      const zoom = Math.min(6, Math.max(1.8, Math.min(VIEW_W / (b.w * 2.6), VIEW_H / (b.h * 2.6))))
      const bags = [...(d.bagsByRegion.get(r.id) ?? [])].sort((a, z) => Number(Boolean(a.retired)) - Number(Boolean(z.retired)))
      return { id: r.id, name: r.name, x: r.centroid[0], y: r.centroid[1], zoom, bags }
    })
    .sort((a, b) => a.x - b.x)
}

const firstSentence = (b: EncyclopediaBag) => {
  const text = b.design?.blurb ?? b.description ?? ''
  const m = text.match(/^.+?[.!?](?=\s|$)/)
  return (m ? m[0] : text).replace(/\s+/g, ' ').trim()
}

/**
 * M1: a slow tour of the bags, state by state, west to east. Starts only from
 * its button; any click, key or scroll stops it and leaves the map where it is.
 */
export function useTour(data: AtlasData | null, apiRef: React.RefObject<AtlasApi | null>) {
  const stops = useMemo(() => (data ? stopsFor(data) : []), [data])
  const [at, setAt] = useState<number | null>(null)
  const timer = useRef(0)

  const stop = () => {
    window.clearTimeout(timer.current)
    apiRef.current?.halt()
    setAt(null)
  }
  const start = () => setAt(0)

  // Fly to each stop, hold, then move on; at the end, fly home.
  useEffect(() => {
    if (at === null) return
    if (at >= stops.length) {
      apiRef.current?.flyHome(FLY_MS)
      setAt(null)
      return
    }
    const s = stops[at]
    apiRef.current?.flyTo(s.x, s.y, s.zoom, FLY_MS)
    timer.current = window.setTimeout(() => setAt((n) => (n === null ? null : n + 1)), FLY_MS + HOLD_MS)
    return () => window.clearTimeout(timer.current)
  }, [at, stops, apiRef])

  // Any real interaction ends the tour (ignoring the tour's own buttons).
  useEndOnInteraction(at !== null, stop)

  return { stops, at, start, stop, running: at !== null }
}

/**
 * Calls `end` on any click, tap, key or wheel outside `[data-tour-ui]` while
 * `active`, so a guided mode stops as soon as the visitor takes over.
 */
export function useEndOnInteraction(active: boolean, end: () => void) {
  const endRef = useRef(end)
  endRef.current = end
  useEffect(() => {
    if (!active) return
    const onAny = (e: Event) => {
      // Escape always ends it, even from its own buttons.
      if ((e as KeyboardEvent).key !== 'Escape' && (e.target as Element | null)?.closest?.('[data-tour-ui]')) return
      endRef.current()
    }
    window.addEventListener('pointerdown', onAny, true)
    window.addEventListener('keydown', onAny, true)
    window.addEventListener('wheel', onAny, true)
    return () => {
      window.removeEventListener('pointerdown', onAny, true)
      window.removeEventListener('keydown', onAny, true)
      window.removeEventListener('wheel', onAny, true)
    }
  }, [active])
}

/**
 * The card a guided mode talks through: over the map's lower-left corner,
 * or under the map on phones, where it would cover most of it.
 */
export function CaptionShell({ children, label, inline = false }: { children: React.ReactNode; label?: string; inline?: boolean }) {
  return (
    <div
      data-tour-ui
      role="status"
      aria-live="polite"
      aria-label={label}
      className={`${inline ? 'w-full sm:w-[min(22rem,100%)]' : 'relative mt-2 w-full sm:absolute sm:mt-0 sm:left-2 sm:bottom-12 z-20 sm:w-[min(22rem,calc(100%-1rem))]'} border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] p-3`}
    >
      {children}
    </div>
  )
}

/** The caption card shown over the map during the tour. */
export function TourCaption({ stop, index, total, onStop }: { stop: Stop; index: number; total: number; onStop: () => void }) {
  const main = stop.bags[0]
  return (
    <CaptionShell>
      <div className="flex gap-3">
        <img src={`${BASE}bags/thumbs/${main.id}.webp`} alt="" className="h-20 w-auto shrink-0 object-contain drop-shadow-[0_1px_1px_rgba(42,31,20,0.35)]" />
        <div className="min-w-0">
          <p className="font-[var(--tj-body)] tracking-[0.18em] text-[0.55rem] uppercase font-semibold opacity-60">
            Stop {index + 1} of {total}
          </p>
          <p className="text-[var(--tj-red)] text-2xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
            {stop.name}
          </p>
          <p className="mt-1 font-[var(--tj-body)] text-[0.8rem] leading-snug">{firstSentence(main)}</p>
          <p className="mt-1 font-[var(--tj-body)] tracking-[0.12em] text-[0.55rem] uppercase opacity-70">
            {stop.bags.map((b) => `${b.name} ${b.year ?? ''}${b.retired ? ' · retired' : ''}`).join(' · ')}
          </p>
        </div>
      </div>
      <div className="mt-2 flex justify-between font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold">
        <Link to={`/encyclopedia/${main.id}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-[var(--tj-red)]">
          Open this bag
        </Link>
        <button type="button" onClick={onStop} className="underline underline-offset-4 hover:text-[var(--tj-red)]">
          Stop tour
        </button>
      </div>
    </CaptionShell>
  )
}
