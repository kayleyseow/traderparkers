import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import TopNav from '../TopNav'
import Footer from '../Footer'
import { useTitle } from '../useTitle'
import AtlasMap from '../atlas/AtlasMap'
import MapKey from '../atlas/MapKey'
import StatsPanel from '../atlas/StatsPanel'
import Facts from '../atlas/Facts'
import DataMethods from '../atlas/DataMethods'
import { SHOW_NOTES } from '../atlas/sources'
import ScrollGate from '../atlas/ScrollGate'
import { TourPanel, useTour } from '../atlas/Tour'
import { RoadTripPanel, useRoadTrip } from '../atlas/RoadTrip'
import { StoreTourMarks, StoreTourPanel, useStoreTour } from '../atlas/StoreTour'
import Celebration from '../atlas/Celebration'
import { DEFAULT_OVERLAYS, OVERLAYS, VIEWS } from '../atlas/layers'
import { useAtlasData } from '../atlas/useAtlasData'
import { useAtlasUrl } from '../atlas/useAtlasUrl'
import { useTimeline } from '../atlas/timeline'
import ToolsBar from '../atlas/ToolsBar'
import PlaceSearch from '../atlas/PlaceSearch'
import { rulerTool, type RulerPoints } from '../atlas/tools/ruler'
import type { AtlasApi } from '../atlas/types'
import type { View } from '../map/geometry'
import { ATLAS_FULL as FULL_VIEW } from '../atlas/canvas'
import { formatLngLat, toLngLat } from '../map/projection'

// Space kept under the map at the bottom of the window.
const BOTTOM_GAP = 16
// Docked (scrolled so the page header is just out of sight), the map sits this far below the window's top.
const DOCK_TOP = 12
const MIN_W = 320
// Below this width the Map Key sits under the map instead of beside it.
const SMALL_SCREEN = '(max-width: 1023px)'

/** The atlas: every bag and store on one full-screen map, with switchable views and layers. */
export default function MapPage() {
  useTitle('Bag Map', "Every Trader Joe's state and city bag and store on one map.")
  const { data, error } = useAtlasData()
  // The release-year view's fill depends on the timeline, so redraw when it moves.
  useTimeline()
  const url = useAtlasUrl(
    VIEWS.map((v) => v.id),
    OVERLAYS.map((o) => o.id),
    DEFAULT_OVERLAYS,
  )
  const [small, setSmall] = useState(() => window.matchMedia?.(SMALL_SCREEN).matches ?? false)
  useLayoutEffect(() => {
    const mq = window.matchMedia?.(SMALL_SCREEN)
    if (!mq) return
    const onChange = () => setSmall(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Full-screen sizing: the map fills the window without scrolling. Its
  // height grows linearly with width, so a few proportional corrections
  // settle on the widest fit.
  const fitRef = useRef<HTMLDivElement>(null)
  const [availH, setAvailH] = useState<number>()
  // The map column's height (map, scale and tour buttons): the Map Key ends level with it.
  const [colH, setColH] = useState<number>()
  const [controlsEl, setControlsEl] = useState<HTMLDivElement | null>(null)
  const [mapView, setMapView] = useState<View>(() => url.initialView ?? FULL_VIEW)
  const [mapPx, setMapPx] = useState(1000)
  const [ruler, setRuler] = useState<RulerPoints | null>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)
  const apiRef = useRef<AtlasApi | null>(null)
  const tour = useTour(data, apiRef)
  const trip = useRoadTrip(apiRef)
  const [tripPending, setTripPending] = useState(false)
  const tripLayerOn = url.layers.has('bag-trip')
  useEffect(() => {
    if (!tripPending || !tripLayerOn) return
    setTripPending(false)
    trip.start()
  }, [tripPending, tripLayerOn])
  // The every-store tour shows the stores and their towns along its route.
  const storeTour = useStoreTour(apiRef, data)
  const [storeTourPending, setStoreTourPending] = useState(false)
  const storeTourLayers = ['store-tour', 'stores', 'places']
  const storeTourLayersOn = storeTourLayers.every((id) => url.layers.has(id))
  useEffect(() => {
    if (!storeTourPending || !storeTourLayersOn) return
    setStoreTourPending(false)
    storeTour.start()
  }, [storeTourPending, storeTourLayersOn])
  // Only one guided mode at a time (and no ruler while one plays).
  const stopGuides = () => {
    setRuler(null)
    tour.stop()
    trip.stop()
    storeTour.stop()
    setTripPending(false)
    setStoreTourPending(false)
  }
  // No scroll bounce on the map page: overscrolling past the footer showed a
  // blank strip of plain background, and scroll gestures are busy zooming here.
  useLayoutEffect(() => {
    const html = document.documentElement
    const prev = html.style.overscrollBehaviorY
    html.style.overscrollBehaviorY = 'none'
    return () => {
      html.style.overscrollBehaviorY = prev
    }
  }, [])
  // Escape puts the ruler away.
  useLayoutEffect(() => {
    if (!ruler) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setRuler(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ruler])
  useLayoutEffect(() => {
    const el = fitRef.current
    if (!el || !data) return
    const fit = () => {
      const maxW = el.parentElement!.clientWidth
      // Beside its key, the map is sized to fill the window once docked (the page
      // header scrolled away); stacked on small screens, to what's left below it.
      const avail = small ? window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - BOTTOM_GAP : window.innerHeight - DOCK_TOP - BOTTOM_GAP
      setAvailH(avail)
      let w = maxW
      for (let i = 0; i < 4; i++) {
        el.style.width = `${w}px`
        const h = el.offsetHeight
        if (Math.abs(h - avail) < 2 || (w >= maxW && h <= avail)) break
        w = Math.max(MIN_W, Math.min(maxW, Math.floor((w * avail) / h)))
      }
      setMapPx(el.clientWidth)
      setColH(el.offsetHeight)
    }
    fit()
    // Refit when the window changes size.
    const ro = new ResizeObserver(fit)
    ro.observe(el.parentElement!)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [data, small])

  // Full screen: the map and its key take the whole screen (the browser's own full screen).
  const stageRef = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageRef.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  const canFullscreen = typeof document !== 'undefined' && !!document.fullscreenEnabled && !small
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void stageRef.current?.requestFullscreen()
  }

  const view = VIEWS.find((v) => v.id === url.viewId) ?? VIEWS[0]
  const overlays = OVERLAYS.filter((o) => url.layers.has(o.id)).sort((a, b) => a.z - b.z)
  const key = data && (
    <MapKey
      data={data}
      views={VIEWS}
      overlays={OVERLAYS}
      viewId={view.id}
      onView={url.setView}
      on={url.layers}
      onToggle={url.setLayer}
      className={small ? 'mt-4 mx-auto max-w-xl' : 'flex flex-col min-h-0'}
    />
  )

  return (
    <main className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] px-4 pt-6 md:pt-8 overflow-hidden">
      <CrumpleOverlay />
      <div className="relative z-10 max-w-6xl mx-auto">
        <TopNav />
        {/* The same page header as the Encyclopedia, Pantry and About; one scroll docks the map under it. */}
        <header className="text-center mb-8">
          <p className="font-[var(--tj-body)] tracking-[0.4em] text-xs uppercase font-semibold border border-[var(--tj-ink)] inline-block px-4 py-1.5 mb-6">
            The Bag Map
          </p>
          <h1 id="atlas-heading" className="text-[var(--tj-red)] text-6xl md:text-7xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
            Every Bag, Every Store
          </h1>
          <p className="font-[var(--tj-body)] italic text-base md:text-lg mt-4 max-w-xl mx-auto opacity-75">
            Geography geek corner; hurry up and scroll!
          </p>
          <div className="mx-auto mt-6 h-px w-32 bg-[var(--tj-ink)]/40" />
        </header>
      </div>
      <section aria-labelledby="atlas-heading" className="relative z-10">
        <PhoneNote />
        <div
          ref={stageRef}
          className="flex items-start gap-4 [&:fullscreen]:bg-[var(--tj-cream)] [&:fullscreen]:px-4 [&:fullscreen]:py-3 [&:fullscreen]:items-center [&:fullscreen]:overflow-auto"
          // Docked, this row fills the window (so the facts stay below it) even where the map and key end higher.
          // In full screen the map can run out of width before height, so it's centered top to bottom, like a matted print.
          style={small ? undefined : { minHeight: availH }}
        >
          <div className="min-w-0 flex-1">
            <div ref={fitRef} className="relative mx-auto max-w-full">
              {data ? (
                <AtlasMap
                  data={data}
                  view={view}
                  overlays={overlays}
                  initialView={url.initialView}
                  onViewChange={(v) => {
                    url.setAt(v)
                    setMapView(v)
                  }}
                  controlsTarget={small ? undefined : controlsEl}
                  fullscreen={canFullscreen ? { on: fullscreen, toggle: toggleFullscreen } : undefined}
                  tool={ruler ? rulerTool(ruler, setRuler) : null}
                  apiRef={apiRef}
                  lensOpen={url.lens}
                  onLens={url.setLens}
                  hideLocator={trip.active || storeTour.active || tour.active}
                  guide={storeTour.running ? StoreTourMarks : null}
                  onHover={(pt) => {
                    const el = readoutRef.current
                    if (!el) return
                    const ll = pt && toLngLat(pt.x, pt.y)
                    el.textContent = ll ? formatLngLat(ll) : ''
                  }}
                >
                  {trip.active && <RoadTripPanel data={data} trip={trip} />}
                  {trip.caption?.kind === 'end' && trip.trip && (
                    <Celebration
                      title="Road Trip Complete!"
                      subtitle={`${trip.trip.stops.length} stops · ${Math.round(trip.milesAt[trip.milesAt.length - 1] || trip.trip.miles).toLocaleString('en-US')} miles · every bag`}
                    />
                  )}
                  {storeTour.active && <StoreTourPanel data={data} tour={storeTour} />}
                  {tour.active && <TourPanel tour={tour} />}
                  {storeTour.caption?.kind === 'end' && (
                    <Celebration title="Every Store Visited!" subtitle={`${storeTour.total} stores · ${storeTour.miles.toLocaleString('en-US')} miles`} />
                  )}
                </AtlasMap>
              ) : null}
              {data && (
                <ToolsBar
                  ref={readoutRef}
                  view={mapView}
                  mapPx={mapPx}
                  ruler={ruler}
                  setRuler={setRuler}
                  touring={tour.running}
                  onTour={() => (tour.running ? tour.stop() : (stopGuides(), tour.start()))}
                  tripPlaying={trip.running}
                  onTrip={() => {
                    if (trip.running) return trip.stop()
                    // Only one guided mode at a time; the trip needs its layer on.
                    stopGuides()
                    // Wait for the layer to be on in the link before flying, or the flight's own
                    // link update can land first and switch the layer back off.
                    if (!url.layers.has('bag-trip')) {
                      url.setLayer('bag-trip', true)
                      setTripPending(true)
                    } else trip.start()
                  }}
                  storeTourPlaying={storeTour.running}
                  onStoreTour={() => {
                    if (storeTour.running) return storeTour.stop()
                    stopGuides()
                    // Same wait as the road trip's, for its route, the stores and the town names.
                    const off = storeTourLayers.filter((id) => !url.layers.has(id))
                    if (off.length) {
                      url.setLayers(Object.fromEntries(off.map((id) => [id, true])))
                      setStoreTourPending(true)
                    } else storeTour.start()
                  }}
                />
              )}
              {!data && (
                <p className="py-24 text-center font-[var(--tj-body)] italic opacity-70">{error ? "The map couldn't load. Try refreshing." : 'Unrolling the map…'}</p>
              )}
            </div>
          </div>
          {!small && data && (
            <aside className="w-64 shrink-0 flex flex-col" style={{ maxHeight: colH ?? availH }}>
              <PlaceSearch data={data} apiRef={apiRef} className="mb-3" />
              <div ref={setControlsEl} className="mb-3 [&>div]:mt-0 [&>div]:justify-start" />
              {key}
            </aside>
          )}
        </div>
        {small && data && (
          <PlaceSearch
            data={data}
            apiRef={apiRef}
            // On a phone the map may be scrolled up out of sight; bring it back to watch the flight.
            onGo={() => fitRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="mt-4 mx-auto max-w-xl"
          />
        )}
        {small && key}
        <ScrollGate anchorRef={fitRef} small={small} />
        {/* Facts, numbers and sources: easier to read here than tucked in the Map Key. */}
        {data && (
          <div className="mt-6 mx-auto max-w-6xl space-y-5">
            <div className="mx-auto max-w-3xl">
              <Facts data={data} apiRef={apiRef} onLayer={(id) => url.setLayer(id, true)} />
            </div>
            {SHOW_NOTES && <StatsPanel data={data} />}
            {SHOW_NOTES && <DataMethods data={data} />}
          </div>
        )}
      </section>
      <div className="relative z-10 max-w-6xl mx-auto">
        <Footer />
      </div>
    </main>
  )
}

const PHONE_NOTE_KEY = 'atlas-phone-note-dismissed'

/** On a phone: the atlas works, but it's made for a bigger screen. Dismissed once, it stays away. */
function PhoneNote() {
  const [show, setShow] = useState(() => {
    if (!(window.matchMedia?.('(max-width: 767px)').matches ?? false)) return false
    try {
      return localStorage.getItem(PHONE_NOTE_KEY) !== '1'
    } catch {
      return true
    }
  })
  if (!show) return null
  return (
    <aside role="note" className="mb-3 border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] px-3.5 py-3">
      <p className="text-[var(--tj-red)] text-xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
        Best on a bigger screen
      </p>
      <p className="mt-1.5 font-[var(--tj-body)] text-sm leading-snug">
        The Bag Map works here, but it’s made for exploring: open it on a laptop or tablet for the full atlas.
      </p>
      <button
        type="button"
        onClick={() => {
          setShow(false)
          try {
            localStorage.setItem(PHONE_NOTE_KEY, '1')
          } catch {}
        }}
        className="mt-2 font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold underline underline-offset-4 hover:text-[var(--tj-red)]"
      >
        Got it
      </button>
    </aside>
  )
}

function CrumpleOverlay() {
  return (
    <svg
      aria-hidden
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none mix-blend-multiply opacity-50"
    >
      <defs>
        <filter id="paperCrumpleMap" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.015" numOctaves="3" seed="7" />
          <feColorMatrix
            type="matrix"
            values="
              0 0 0 0 0.20
              0 0 0 0 0.14
              0 0 0 0 0.08
              0 0 0 0.40 0"
          />
        </filter>
      </defs>
      <rect width="100%" height="100%" filter="url(#paperCrumpleMap)" />
    </svg>
  )
}
