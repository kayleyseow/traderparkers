import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { EncyclopediaBag, PantryBag, Store } from '../types'
import UsMap from '../UsMap'
import TopNav from '../TopNav'
import Footer from '../Footer'
import { useTitle } from '../useTitle'

const BASE = import.meta.env.BASE_URL
const NO_BAGS: PantryBag[] = []
// Space kept under the map (and its legend) at the bottom of the window.
const BOTTOM_GAP = 16
const MIN_W = 320

/** The Encyclopedia's heat map on its own page, with every store and city ring. */
export default function MapPage() {
  useTitle('Bag Map', "Every Trader Joe's state and city bag on one map.")
  const [entries, setEntries] = useState<EncyclopediaBag[] | null>(null)
  const [stores, setStores] = useState(new Map<string, Store>())
  useEffect(() => {
    fetch(`${BASE}data/encyclopedia.json`, { cache: 'no-cache' })
      .then((r) => r.json() as Promise<EncyclopediaBag[]>)
      .then(setEntries)
      .catch(() => setEntries([]))
    fetch(`${BASE}data/stores.json`, { cache: 'no-cache' })
      .then((r) => r.json() as Promise<Store[]>)
      .then((list) => setStores(new Map(list.map((st) => [String(st.storeNumber), st]))))
      .catch(() => {})
  }, [])
  const byId = useMemo(() => new Map((entries ?? []).map((b) => [b.id, b])), [entries])

  // Full-screen sizing: the map and its legend fill the window without
  // scrolling. Their height grows almost linearly with width, so a few
  // proportional corrections settle on the widest fit.
  const fitRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = fitRef.current
    if (!el || !entries) return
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
    // Refit when the window changes and when the map grows as its shapes load.
    const ro = new ResizeObserver(fit)
    ro.observe(el.parentElement!)
    ro.observe(el)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [entries])

  return (
    <main className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] px-4 pt-6 md:pt-8 overflow-hidden">
      <CrumpleOverlay />
      <div className="relative z-10 max-w-6xl mx-auto">
        <TopNav />
      </div>
      <div className="relative z-10">
        <div ref={fitRef} className="mx-auto max-w-full">
          {entries && (
            <UsMap
              catalog
              hideTitle
              wide
              bordered={false}
              allStores
              cityRings
              stickerToggle
              title="Coast to Coast"
              bags={NO_BAGS}
              stores={stores}
              encyclopediaById={byId}
            />
          )}
        </div>
      </div>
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
