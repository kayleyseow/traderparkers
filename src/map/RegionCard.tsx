import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { EncyclopediaBag, PantryBag, Store } from '../types'
import { parseLocalDate } from '../dates'
import { defaultReferencePhotos, photoUrl } from '../bagPhotos'
import type { MapRegion } from './geometry'

const BASE = import.meta.env.BASE_URL
const CARD_WIDTH = 260

export type RegionBag = { entry: EncyclopediaBag; owned?: PantryBag }

export function formatMonth(iso: string) {
  return parseLocalDate(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

/** The hover/tap card for a state (or a store pin): its bags, each linking to its page. */
export function RegionCard({
  region,
  list,
  stores,
  x,
  y,
  containerLeft,
  containerHeight,
  pinned,
  focusFirst,
  catalog = false,
  note,
  newTab = false,
}: {
  catalog?: boolean
  /** A short line under the state's name (the atlas shows its store count). */
  note?: string
  /** Open bag pages in a new tab (the atlas, so the map stays put). */
  newTab?: boolean
  focusFirst: boolean
  region: MapRegion
  list: RegionBag[]
  stores: Map<string, Store>
  x: number
  y: number
  containerLeft: number
  containerHeight: number
  pinned: boolean
}) {
  // Stick to the cursor: sit to its right, or flip to its left when the card
  // would run off the viewport. Only the viewport edge limits it, not the map.
  const viewportW = document.documentElement.clientWidth
  const width = Math.min(CARD_WIDTH, viewportW - 16)
  const fitsRight = containerLeft + x + 14 + width <= viewportW - 8
  const left = fitsRight ? x + 14 : Math.max(8 - containerLeft, x - 14 - width)
  const above = y > containerHeight * 0.55
  const style: React.CSSProperties = {
    left,
    top: above ? y - 14 : y + 14,
    width,
    transform: above ? 'translateY(-100%)' : undefined,
  }

  const cardRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focusFirst) cardRef.current?.querySelector<HTMLElement>('a')?.focus()
  }, [focusFirst, region.id])

  return (
    <div
      ref={cardRef}
      style={style}
      role={pinned ? 'dialog' : undefined}
      aria-label={pinned ? `${region.name} bags` : undefined}
      aria-hidden={pinned ? undefined : true}
      className={`absolute z-20 border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] px-3.5 py-3 text-left ${pinned ? '' : 'pointer-events-none'}`}
    >
      <p className={`text-[var(--tj-red)] text-2xl leading-none ${note ? 'mb-1' : 'mb-2'}`} style={{ fontFamily: 'var(--tj-script)' }}>
        {region.name}
      </p>
      {note && <p className="mb-2 font-[var(--tj-body)] tracking-[0.18em] text-[0.55rem] uppercase opacity-60">{note}</p>}
      {list.length === 0 ? (
        <p className="font-[var(--tj-body)] italic text-sm opacity-75">No Trader Joe's bag for this one (yet).</p>
      ) : (
        <ul className="space-y-2">
          {(catalog ? [...list].sort((a, b) => Number(Boolean(a.entry.retired)) - Number(Boolean(b.entry.retired))) : list).map(({ entry, owned }) => {
            const store = owned ? stores.get(owned.storeNumber) : undefined
            const detail = catalog
              ? [entry.year, entry.retired && 'Retired', (entry.variants?.length ?? 0) > 1 && `${entry.variants!.length} editions`]
                  .filter(Boolean)
                  .join(' · ')
              : owned
                ? [formatMonth(owned.dateAcquired), store?.city && `${store.city}, ${store.state}`].filter(Boolean).join(' · ')
                : 'Not yet'
            return (
              <li key={entry.id}>
                <Link
                  to={owned && !catalog ? `/bags/${owned.slug}` : `/encyclopedia/${entry.id}`}
                  {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="group block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]"
                  tabIndex={pinned ? 0 : -1}
                >
                  <span className="flex items-center gap-2.5">
                    <BagThumb entry={entry} ownedPhoto={catalog ? undefined : owned?.photos[0]} owned={catalog || Boolean(owned)} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-[var(--tj-body)] font-semibold text-sm group-hover:text-[var(--tj-red)]">
                        {!catalog && (
                          <span aria-hidden className={owned ? 'text-[var(--tj-red)]' : 'opacity-40'}>
                            {owned ? '●' : '○'}
                          </span>
                        )}
                        {entry.name}
                      </span>
                      <span className={`block ${catalog ? '' : 'pl-[1.1rem]'} font-[var(--tj-body)] tracking-[0.18em] text-[0.55rem] uppercase opacity-60`}>
                        {detail}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {pinned && list.length > 0 && (
        <p className="mt-2 font-[var(--tj-body)] italic text-[0.7rem] opacity-50">Tap a bag to open it</p>
      )}
    </div>
  )
}

function BagThumb({ entry, ownedPhoto, owned }: { entry: EncyclopediaBag; ownedPhoto?: string; owned: boolean }) {
  // Prefer Parker's own photo, then the small pre-made thumbnail; a bag added after
  // the thumbnails were last generated falls back to its full front reference photo.
  const photos = defaultReferencePhotos(entry)
  const front = photos.find((p) => /(^|[/_])front\.[a-z]+$/i.test(p)) ?? photos[0]
  const candidates = [
    ownedPhoto && photoUrl(ownedPhoto),
    `${BASE}bags/thumbs/${entry.id}.webp`,
    front && photoUrl(front),
  ].filter(Boolean) as string[]
  const [attempt, setAttempt] = useState(0)
  const src = candidates[attempt]
  return (
    <span className="shrink-0 w-11 h-14 flex items-center justify-center">
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setAttempt((a) => a + 1)}
          className={`max-w-full max-h-full object-contain drop-shadow-[0_1px_1px_rgba(42,31,20,0.35)] ${owned ? '' : 'grayscale opacity-60'}`}
        />
      )}
    </span>
  )
}
