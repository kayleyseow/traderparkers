import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router'
import { regionBoxes } from '../map/geometry'
import { ATLAS_H as VIEW_H, ATLAS_W as VIEW_W } from './canvas'
import type { EncyclopediaBag } from '../types'
import type { AtlasApi, AtlasData } from './types'
import { TripPanel, useTrip, type Pt, type TripRoute } from './RoadTrip'
import { bagTourPlay } from './tripPlay'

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
 * M1: a slow tour of the bags, state by state, west to east, on the same
 * player as the road trip and the every-store tour: Back, Play/Pause, Next,
 * the count and Stop along the map's bottom; touching the map pauses it and
 * Escape ends it. At the end the map flies home.
 */
export function useTour(data: AtlasData | null, apiRef: React.RefObject<AtlasApi | null>) {
  const stops = useMemo(() => (data ? stopsFor(data) : []), [data])
  const route = useMemo<TripRoute | null>(() => {
    if (stops.length < 2) return null
    return {
      points: stops.map((s) => [s.x, s.y] as Pt),
      milesAt: stops.map(() => 0),
      play: bagTourPlay,
      driveMs: () => FLY_MS,
      holdMs: () => HOLD_MS,
      reducedMs: () => FLY_MS,
      // Each state framed at its own zoom, centered in the part of the map above the bottom band.
      camera: (i, { ms, reserve }) => {
        const s = stops[i]
        return { x: s.x, y: s.y + (reserve * (VIEW_H / s.zoom)) / 2, zoom: s.zoom, ms: Math.max(ms, FLY_MS) }
      },
      endMaxZoom: 1,
    }
  }, [stops])
  const trip = useTrip(apiRef, route)
  // No closing card for this tour: at the end, put the map back to the whole country.
  const ended = trip.caption?.kind === 'end'
  useEffect(() => {
    if (!ended) return
    trip.stop()
    apiRef.current?.flyHome(FLY_MS)
  }, [ended])
  const at = trip.index
  return { ...trip, stops, at, running: trip.running || (trip.caption?.kind === 'stop') }
}
export type BagTour = ReturnType<typeof useTour>

/** Tour the bags' bottom band: its caption card beside the same controls as the other trips. */
export function TourPanel({ tour }: { tour: BagTour }) {
  if (tour.at === null || !tour.stops[tour.at]) return null
  return (
    <TripPanel trip={tour} noun="tour">
      <TourCaption stop={tour.stops[tour.at]} index={tour.at} total={tour.stops.length} onStop={tour.stop} inline />
    </TripPanel>
  )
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
export function TourCaption({ stop, index, total, onStop, inline = false }: { stop: Stop; index: number; total: number; onStop: () => void; inline?: boolean }) {
  const main = stop.bags[0]
  return (
    <CaptionShell inline={inline}>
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
