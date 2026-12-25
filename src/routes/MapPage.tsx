import { useLayoutEffect, useRef, useState } from 'react'
import TopNav from '../TopNav'
import Footer from '../Footer'
import { useTitle } from '../useTitle'
import AtlasMap from '../atlas/AtlasMap'
import MapKey from '../atlas/MapKey'
import { DEFAULT_OVERLAYS, OVERLAYS, VIEWS } from '../atlas/layers'
import { useAtlasData } from '../atlas/useAtlasData'

// Space kept under the map at the bottom of the window.
const BOTTOM_GAP = 16
const MIN_W = 320
const SMALL_SCREEN = '(max-width: 767px)'

/** The atlas: every bag and store on one full-screen map, with switchable views and layers. */
export default function MapPage() {
  useTitle('Bag Map', "Every Trader Joe's state and city bag and store on one map.")
  const { data, error } = useAtlasData()
  const [viewId, setViewId] = useState(VIEWS[0].id)
  const [on, setOn] = useState(() => new Set(DEFAULT_OVERLAYS))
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
  useLayoutEffect(() => {
    const el = fitRef.current
    if (!el || !data) return
    const fit = () => {
      const maxW = el.parentElement!.clientWidth
      const avail = window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - BOTTOM_GAP
      let w = maxW
      for (let i = 0; i < 4; i++) {
        el.style.width = `${w}px`
        const h = el.offsetHeight
        if (Math.abs(h - avail) < 2 || (w >= maxW && h <= avail)) break
        w = Math.max(MIN_W, Math.min(maxW, Math.floor((w * avail) / h)))
      }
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
  }, [data])

  const view = VIEWS.find((v) => v.id === viewId) ?? VIEWS[0]
  const overlays = OVERLAYS.filter((o) => on.has(o.id))
  const toggle = (id: string, value: boolean) =>
    setOn((cur) => {
      const next = new Set(cur)
      if (value) next.add(id)
      else next.delete(id)
      return next
    })
  const key = data && (
    <MapKey
      data={data}
      views={VIEWS}
      overlays={OVERLAYS}
      viewId={view.id}
      onView={setViewId}
      on={on}
      onToggle={toggle}
      className={small ? 'mt-4' : 'absolute left-0 bottom-0 w-60'}
    />
  )

  return (
    <main className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] px-4 pt-6 md:pt-8 overflow-hidden">
      <CrumpleOverlay />
      <div className="relative z-10 max-w-6xl mx-auto">
        <TopNav />
      </div>
      <section aria-labelledby="atlas-heading" className="relative z-10">
        <h1 id="atlas-heading" className="sr-only">
          Bag Map
        </h1>
        <div ref={fitRef} className="mx-auto max-w-full">
          {data ? (
            <AtlasMap data={data} view={view} overlays={overlays}>
              {!small && key}
            </AtlasMap>
          ) : (
            <p className="py-24 text-center font-[var(--tj-body)] italic opacity-70">{error ? "The map couldn't load. Try refreshing." : 'Unrolling the map…'}</p>
          )}
        </div>
        {small && key}
      </section>
      <div className="relative z-10 max-w-6xl mx-auto">
        <Footer />
      </div>
    </main>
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
