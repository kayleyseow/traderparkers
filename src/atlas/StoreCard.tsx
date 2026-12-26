import { useEffect, useMemo, useRef, useLayoutEffect, useState } from 'react'
import { Link } from 'react-router'
import { useJson } from './useJson'
import { localClock, timeZoneOf } from './timezones'
import { milesBetween } from '../map/projection'
import { StorePhoto } from './StorePhoto'
import type { EncyclopediaBag, Store } from '../types'
import type { AtlasData } from './types'

const BASE = import.meta.env.BASE_URL
const CARD_WIDTH = 300
const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.55rem] uppercase font-semibold'
// City bags are sold only in their own city.
const CITY_BAGS = new Set(['or-portland', 'il-chicago', 'pa-philadelphia', 'ma-boston'])
// California's two bags split north and south; stores in between could carry either.
const NORCAL_LAT = 37.0
const SOCAL_LAT = 34.6

type Hours = Record<string, Record<string, [string, string]>>
type Coords = Record<string, [number, number]>

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
function fmtTime(hhmm: string) {
  const m = toMin(hhmm)
  const h = Math.floor(m / 60) % 24
  const mm = m % 60
  const suffix = h < 12 ? 'am' : 'pm'
  const h12 = h % 12 || 12
  return `${h12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${suffix}`
}

/** The current bags a store sells, and whether it's a California store between the two bags' areas. */
export function bagsAt(
  store: Store,
  lat: number | undefined,
  data: AtlasData,
): { bags: EncyclopediaBag[]; between: boolean; cityOnly: EncyclopediaBag[] } {
  const city = (store.city ?? '').toLowerCase()
  let between = false
  const current = (data.bagsByRegion.get(store.state) ?? []).filter((b) => !b.retired)
  const bags = current.filter((b) => {
    if (CITY_BAGS.has(b.id)) return b.name.toLowerCase() === city
    if (b.id === 'ca-norcal' || b.id === 'ca-socal') {
      if (lat === undefined) return true
      if (lat > SOCAL_LAT && lat < NORCAL_LAT) {
        between = true
        return true
      }
      return b.id === 'ca-norcal' ? lat >= NORCAL_LAT : lat <= SOCAL_LAT
    }
    return true
  })
  // The state's city bags this store doesn't sell (e.g. Oregon's only bag is Portland's).
  const cityOnly = current.filter((b) => CITY_BAGS.has(b.id) && !bags.includes(b))
  return { bags, between: between && bags.length > 1, cityOnly }
}

/**
 * A store's card on the atlas: its storefront, address, today's hours, the
 * bags it sells and a few numbers. Opens pinned near the click; on phones it
 * sits along the bottom of the screen.
 */
export function StoreCard({
  data,
  storeNumber,
  x,
  y,
  containerLeft,
  containerTop,
  containerWidth,
  containerHeight,
  focusFirst,
  onClose,
}: {
  data: AtlasData
  storeNumber: string
  /** Where it opened, in pixels from the map's top-left corner. */
  x: number
  y: number
  /** The map's top-left corner on screen. */
  containerLeft: number
  containerTop: number
  /** The map's size; the card stays inside it. */
  containerWidth?: number
  containerHeight?: number
  focusFirst: boolean
  onClose: () => void
}) {
  const store = data.stores.get(storeNumber)
  const hours = useJson<Hours>('store-hours.json')
  const coords = useJson<Coords>('store-coords.json')
  const elevations = useJson<Record<string, number>>('store-elevations.json')
  const ll = coords?.[storeNumber]

  const nearest = useMemo(() => {
    if (!coords || !ll) return null
    let best: { n: string; mi: number } | null = null
    for (const [n, c] of Object.entries(coords)) {
      if (n === storeNumber) continue
      const mi = milesBetween(ll, c)
      if (!best || mi < best.mi) best = { n, mi }
    }
    return best
  }, [coords, ll, storeNumber])

  const today = useMemo(() => {
    if (!store || !ll || !hours) return null
    const { weekday, minutes } = localClock(new Date(), timeZoneOf(store.state, ll[0], ll[1]))
    const day = hours[storeNumber]?.[weekday]
    if (!day || (day[0] === '00:00' && day[1] === '00:00')) return { listed: false as const }
    return { listed: true as const, open: minutes >= toMin(day[0]) && minutes < toMin(day[1]), from: day[0], to: day[1] }
  }, [store, ll, hours, storeNumber])

  const cardRef = useRef<HTMLDivElement>(null)
  // The card's real height, measured, so it can slide up or down to fit in the map.
  const [cardH, setCardH] = useState(0)
  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setCardH(el.offsetHeight))
    ro.observe(el)
    setCardH(el.offsetHeight)
    return () => ro.disconnect()
  }, [storeNumber])
  useEffect(() => {
    if (focusFirst) cardRef.current?.querySelector<HTMLElement>('button')?.focus()
  }, [focusFirst, storeNumber])

  if (!store) return null
  const { bags, between, cityOnly } = bagsAt(store, ll?.[1], data)
  const elevation = elevations?.[storeNumber]
  const address = [store.streetAddress, [store.city, [store.state, store.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean)
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`Trader Joe's, ${address.join(', ')}`)}`

  // Beside the store, inside the map: right of it unless that runs past the map's
  // right edge, then left; above or below, whichever has more room. On phones,
  // along the bottom of the screen.
  const viewportW = document.documentElement.clientWidth
  const viewportH = window.innerHeight
  const phone = viewportW < 640
  let style: React.CSSProperties | undefined
  if (!phone) {
    // The map's own edges, or the screen's where the map runs past it.
    const right = Math.min(containerWidth ?? Infinity, viewportW - containerLeft)
    const bottom = Math.min(containerHeight ?? Infinity, viewportH - containerTop)
    const top = Math.max(0, -containerTop)
    const width = Math.min(CARD_WIDTH, right - 16)
    const fitsRight = x + 14 + width <= right - 8
    const left = fitsRight ? x + 14 : Math.max(8, x - 14 - width)
    // Beside the store, its top level with the pin's head, slid up as far as needed
    // to fit the whole card in the map; it only scrolls if the map is shorter than it.
    const room = bottom - top - 16
    const h = Math.min(cardH || 0, room)
    const cardTop = Math.max(top + 8, Math.min(y - 36, bottom - 8 - h))
    style = { left, width, top: cardTop, maxHeight: Math.max(200, room) }
  }

  const link = 'underline underline-offset-4 hover:text-[var(--tj-red)]'
  return (
    <div
      ref={cardRef}
      style={style}
      role="dialog"
      aria-label={`${store.name} Trader Joe's`}
      className={`${phone ? 'fixed inset-x-2 bottom-2 max-h-[70vh]' : 'absolute'} z-30 overflow-y-auto overscroll-contain border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] px-3.5 py-3 text-left font-[var(--tj-body)]`}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className={`absolute right-1.5 top-1.5 z-10 flex items-center justify-center border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] leading-none hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] ${phone ? 'h-9 w-9 text-xl' : 'h-7 w-7 text-base'}`}
      >
        ×
      </button>
      <StorePhoto store={store} className="mb-2 mr-9" />
      <p className={`${SMALL_CAPS} opacity-60`}>Store #{store.storeNumber}</p>
      <p className="pr-9 text-[var(--tj-red)] text-2xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
        {store.name}
      </p>
      <address className="mt-1 not-italic text-[0.85rem] leading-snug">
        {address.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
        {store.phone && (
          <a href={`tel:${store.phone.replace(/[^\d+]/g, '')}`} className={`block w-fit ${link}`}>
            {store.phone}
          </a>
        )}
      </address>

      {today && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem]">
          {today.listed ? (
            <>
              <span
                className={`${SMALL_CAPS} px-1.5 py-0.5 border border-[var(--tj-ink)] ${today.open ? 'bg-[var(--tj-red)] text-[#fbf5e6]' : 'bg-[var(--tj-ink)] text-[#fbf5e6]'}`}
              >
                {today.open ? 'Open now' : 'Closed'}
              </span>
              <span>
                Today {fmtTime(today.from)} – {fmtTime(today.to)}
              </span>
            </>
          ) : (
            <span className="italic opacity-75">Hours not listed</span>
          )}
        </p>
      )}

      <p className={`mt-3 ${SMALL_CAPS} opacity-60`}>Bags sold here</p>
      {bags.length === 0 && cityOnly.length > 0 ? (
        <p className="mt-1 text-sm">
          <span className="italic opacity-75">None at this store. </span>
          {cityOnly.map((b, i) => (
            <span key={b.id}>
              {i > 0 && ' '}
              The{' '}
              <Link to={`/encyclopedia/${b.id}`} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2 hover:text-[var(--tj-red)]">
                {b.name}
              </Link>{' '}
              bag is sold only in {b.name}.
            </span>
          ))}
        </p>
      ) : bags.length === 0 ? (
        <p className="mt-1 italic text-sm opacity-75">No bag for this state yet</p>
      ) : (
        <>
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1.5">
            {bags.map((b) => (
              <li key={b.id}>
                <Link to={`/encyclopedia/${b.id}`} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-2">
                  <img src={`${BASE}bags/thumbs/${b.id}.webp`} alt="" loading="lazy" className="h-12 w-9 shrink-0 object-contain drop-shadow-[0_1px_1px_rgba(42,31,20,0.35)]" />
                  <span className="text-sm font-semibold leading-tight group-hover:text-[var(--tj-red)] underline-offset-2 group-hover:underline">{b.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          {between && <p className="mt-1 italic text-[0.7rem] opacity-60">One or the other, depending on the store</p>}
        </>
      )}

      {(nearest || elevation !== undefined) && (
        <dl className="mt-3 grid grid-cols-2 gap-2">
          {nearest && (
            <div>
              <dt className={`${SMALL_CAPS} opacity-60`}>Nearest other store</dt>
              <dd className="text-sm tabular-nums">{nearest.mi < 10 ? nearest.mi.toFixed(1) : Math.round(nearest.mi).toLocaleString('en-US')} mi</dd>
            </div>
          )}
          {elevation !== undefined && (
            <div>
              <dt className={`${SMALL_CAPS} opacity-60`}>Elevation</dt>
              <dd className="text-sm tabular-nums">{Math.round(elevation).toLocaleString('en-US')} ft</dd>
            </div>
          )}
        </dl>
      )}

      <div className={`mt-3 flex gap-4 ${SMALL_CAPS} text-[0.6rem]`}>
        {store.url && (
          <a href={store.url} target="_blank" rel="noopener noreferrer" className={link}>
            Store page
          </a>
        )}
        <a href={directions} target="_blank" rel="noopener noreferrer" className={link}>
          Directions
        </a>
      </div>
    </div>
  )
}
