import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { type CategoryVisibility, DEFAULT_VISIBILITY, type EncyclopediaBag, type PantryBag, type Store } from '../types'
import { ANGLE_ORDER, type Angle, inferAngleMap } from '../bagPhotos'
import { type Item, type Model, type Neighbors, buildModel } from './encyclopedia/bag/model'
import { AngleStrip, PhotoFrame } from './encyclopedia/bag/PhotoFrame'
import { PhotoDots } from './encyclopedia/bag/PhotoDots'
import { EndBar, GUTTERED, MarginNav, type NavLabels, useInView } from './encyclopedia/bag/BagNav'
import { AngleCaption, Credit, FOCUS, FingerIcon, LABEL } from './encyclopedia/bag/ui'
import TopNav from '../TopNav'
import Footer from '../Footer'
import MaterialChips from '../MaterialChips'
import StoreChip from '../StoreChip'
import { useTitle } from '../useTitle'
import { parseLocalDate } from '../dates'

const BASE = import.meta.env.BASE_URL

/* ───────────────────────── PAGE ───────────────────────── */

type LoadedData = {
  encyclopedia: EncyclopediaBag[]
  pantry: PantryBag[]
  stores: Map<string, Store>
  visibility: CategoryVisibility
}

export default function BagDetail() {
  const { slug } = useParams<{ slug: string }>()
  const [data, setData] = useState<LoadedData | null>(null)

  useEffect(() => {
    Promise.all([
      fetch(`${BASE}data/encyclopedia.json`, { cache: 'no-cache' }).then((r) => r.json() as Promise<EncyclopediaBag[]>),
      fetch(`${BASE}data/pantry.json`, { cache: 'no-cache' }).then((r) => r.json() as Promise<PantryBag[]>),
      fetch(`${BASE}data/stores.json`, { cache: 'no-cache' }).then((r) => r.json() as Promise<Store[]>),
      // Which kinds of bag the Pantry shows; the arrows step through the same ones.
      fetch(`${BASE}data/visibility.json`, { cache: 'no-cache' })
        .then((r) => (r.ok ? (r.json() as Promise<CategoryVisibility>) : null))
        .catch(() => null),
    ])
      .then(([encyclopedia, pantry, storeList, visibility]) => {
        setData({
          encyclopedia,
          pantry,
          stores: new Map(storeList.map((s) => [s.storeNumber, s])),
          visibility: { ...DEFAULT_VISIBILITY, ...(visibility ?? {}) },
        })
      })
      .catch(() => setData({ encyclopedia: [], pantry: [], stores: new Map(), visibility: DEFAULT_VISIBILITY }))
  }, [])

  const titleBag = data?.pantry.find((b) => b.slug === slug)
  const titleEncyclopedia = titleBag?.encyclopediaId
    ? data?.encyclopedia.find((c) => c.id === titleBag.encyclopediaId)
    : undefined
  useTitle(
    titleBag?.name ?? 'Bag',
    titleEncyclopedia?.description ?? titleBag?.memory,
    true,
  )

  if (!data) return <LoadingState />

  const bag = data.pantry.find((b) => b.slug === slug)
  if (!bag) return <NotLogged slug={slug} />

  const encyclopediaEntry = bag.encyclopediaId
    ? data.encyclopedia.find((c) => c.id === bag.encyclopediaId)
    : undefined
  const store = data.stores.get(bag.storeNumber)

  // Keyed by bag so the photo starts on the front again when the arrows move to another bag.
  return (
    <BagView
      key={bag.slug}
      bag={bag}
      pantry={data.pantry}
      encyclopedia={data.encyclopedia}
      encyclopediaEntry={encyclopediaEntry}
      store={store}
      visibility={data.visibility}
    />
  )
}

/* ──────────────────────── VIEW ──────────────────────── */

function BagView({
  bag,
  pantry,
  encyclopedia,
  encyclopediaEntry,
  store,
  visibility,
}: {
  bag: PantryBag
  pantry: PantryBag[]
  encyclopedia: EncyclopediaBag[]
  encyclopediaEntry: EncyclopediaBag | undefined
  store: Store | undefined
  visibility: CategoryVisibility
}) {
  // The same photo frame as the Encyclopedia, showing the front and back: ‹ › and swipe to turn it.
  // Parker's own photos win when she has uploaded them; until then, the catalog's.
  const usingReference = bag.photos.length === 0
  const model = useMemo(() => diaryModel(bag, encyclopediaEntry), [bag, encyclopediaEntry])
  const item = model?.items[0]
  const [angle, setAngle] = useState<Angle | undefined>(item?.angles[0])
  const stepAngle = (dir: 1 | -1) => {
    if (!item || item.angles.length < 2) return
    const i = angle ? item.angles.indexOf(angle) : 0
    setAngle(item.angles[(i + dir + item.angles.length) % item.angles.length])
  }

  // Later / earlier bag, in the Pantry's own order: newest first.
  const nb = useMemo(() => pantryNeighbors(pantry, encyclopedia, bag, visibility), [pantry, encyclopedia, bag, visibility])
  const slugFor = useMemo(() => {
    const m = new Map(pantry.filter((b) => b.encyclopediaId).map((b) => [b.encyclopediaId!, b.slug]))
    return (e: EncyclopediaBag) => `/bags/${m.get(e.id) ?? ''}`
  }, [pantry])
  const endBar = useRef<HTMLElement>(null)
  const barInView = useInView(endBar)
  // The side arrows also stay hidden while the arrows up top are still on screen.
  const topNav = useRef<HTMLElement>(null)
  const topInView = useInView(topNav)
  // They show only after a moment with neither row on screen, and hide at once, so
  // scrolling through the gap between the two rows doesn't flash them on and off.
  const sideVisible = useSettledTrue(!barInView && !topInView, 500)

  // ← and → step to the later and earlier bag, unless typing or turning the photo.
  const navigate = useNavigate()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="group"], [role="slider"]')) return
      const to = e.key === 'ArrowLeft' ? nb.prev : nb.next
      if (!to) return
      e.preventDefault()
      navigate(slugFor(to))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nb, slugFor, navigate])

  const displayName = encyclopediaEntry?.region ?? encyclopediaEntry?.name ?? bag.name ?? bag.slug

  return (
    <main className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] overflow-x-clip">
      <CrumpleOverlay />

      <div className={`relative z-10 max-w-6xl ${GUTTERED} mx-auto px-4 md:px-8 pt-6 pb-12 md:pt-8 md:pb-16`}>
        <TopNav />

        {/* Back to pantry — kraft microcopy, quiet but obvious. Sits above the
            two-column layout so the journal page feels like a stop along a
            path, not a destination in itself. */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Link
          to="/pantry"
          className="inline-flex items-center gap-2 font-[var(--tj-body)] tracking-[0.22em] text-[0.65rem] uppercase font-semibold opacity-65 hover:opacity-100 hover:text-[var(--tj-red)] transition-colors"
        >
          <img
            src={`${BASE}decor/icons/finger-point-left.svg`}
            alt=""
            aria-hidden
            className="h-3 w-auto opacity-80 select-none"
          />
          Back to the Pantry
        </Link>
        <TopBagNav nb={nb} hrefFor={slugFor} ref={topNav} />
        </div>

        {/* Journal layout: photo column on the left, Parker's-side story on the
            right. Stacks on mobile. */}
        <div className="grid md:grid-cols-12 gap-x-12 gap-y-8 mt-6 items-start">
          {/* LEFT — the photo, as on the Encyclopedia page */}
          <section className="md:col-span-7 flex flex-col items-center">
            {model && item ? (
              <>
                <PhotoFrame model={model} item={item} angle={angle} onStep={stepAngle} className={FRAME_SIZING} />
                <PhotoDots item={item} angle={angle} />
                <AngleStrip item={item} angle={angle} onPick={setAngle} />
                <AngleCaption item={item} angle={angle} className="mt-3 text-center max-w-md" />
                {usingReference ? (
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                    <p className={`${LABEL} text-[0.6rem]! opacity-50`}>Catalog reference photo · Parker’s own coming soon</p>
                    <Credit item={item} angle={angle} />
                  </div>
                ) : null}
              </>
            ) : (
              <div className="w-full max-w-[260px] aspect-[4/5] border-2 border-[var(--tj-ink)] bg-[var(--tj-cream-dark)] flex items-center justify-center text-[var(--tj-ink)]/30 text-4xl">
                ✦
              </div>
            )}
          </section>

          {/* RIGHT — journal-side info */}
          <section className="md:col-span-5 flex flex-col gap-8">
            {/* Name — the type is kept as a quiet label so the personal
                content below carries the visual weight. */}
            <header>
              <p className="font-[var(--tj-body)] tracking-[0.4em] text-[0.7rem] uppercase font-semibold opacity-55 mb-3">
                {encyclopediaTypeLabel(encyclopediaEntry)}
              </p>

              <h1
                className="text-[var(--tj-red)] text-5xl md:text-6xl leading-none"
                style={{ fontFamily: 'var(--tj-script)' }}
              >
                {displayName}
              </h1>
            </header>

            {/* When & where — a journal-style dateline leading the entry. */}
            <dl className="border-t border-[var(--tj-ink)]/30 pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <dt className="font-[var(--tj-body)] tracking-[0.3em] text-[0.6rem] uppercase font-bold opacity-55 mb-2">
                  Acquired
                </dt>
                <dd className="font-[var(--tj-body)] text-base">
                  {formatDate(bag.dateAcquired)}
                </dd>
              </div>
              <div>
                <dt className="font-[var(--tj-body)] tracking-[0.3em] text-[0.6rem] uppercase font-bold opacity-55 mb-2">
                  Found at
                </dt>
                <dd className="text-sm">
                  <StoreChip storeNumber={bag.storeNumber} store={store} />
                </dd>
              </div>
            </dl>

            {/* Parker's note — the centerpiece, landing after the dateline. */}
            {bag.memory && (
              <div className="border-t border-[var(--tj-ink)]/30 pt-6">
                <h2 className="font-[var(--tj-body)] tracking-[0.3em] text-[0.7rem] uppercase font-bold mb-3 opacity-70">
                  Parker’s note
                </h2>
                <p className="italic text-lg md:text-xl leading-relaxed border-l-2 border-[var(--tj-red)]/50 pl-4">
                  “{bag.memory}”
                </p>
              </div>
            )}

            {/* Catalog cross-reference — materials + the encyclopedia link,
                demoted to a quiet footer beneath the personal details. */}
            <div className="border-t border-[var(--tj-ink)]/20 pt-6 flex flex-col gap-4">
              <MaterialChips materials={encyclopediaEntry?.materials} />
              {encyclopediaEntry && (
                <Link
                  to={`/encyclopedia/${encyclopediaEntry.id}`}
                  className="inline-flex items-center gap-2 font-[var(--tj-body)] tracking-[0.22em] text-[0.65rem] uppercase font-semibold underline-offset-4 hover:underline opacity-70 hover:opacity-100"
                >
                  See this bag in the encyclopedia
                  <span aria-hidden>→</span>
                </Link>
              )}
            </div>
          </section>
        </div>

        <EndBar nb={nb} ref={endBar} hrefFor={slugFor} labels={DIARY_LABELS} />
        <MarginNav nb={nb} visible={sideVisible} hrefFor={slugFor} labels={DIARY_LABELS} />
      </div>

      <Footer />
    </main>
  )
}

/* ──────────────────────── HELPERS ──────────────────────── */

// The frame's width is capped by the window height so the whole photo (and what sits under it) fits on screen.
const FRAME_SIZING = 'max-w-[min(260px,calc((100svh-13rem)*var(--ar)))] md:max-w-[min(520px,calc((100vh-24rem)*var(--ar)))]'

/** True only once `on` has held for `ms`; false straight away. */
function useSettledTrue(on: boolean, ms: number) {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!on) return setSettled(false)
    const t = window.setTimeout(() => setSettled(true), ms)
    return () => window.clearTimeout(t)
  }, [on, ms])
  return on && settled
}

/** Diary pages show just these two sides of the bag. */
const DIARY_ANGLES: Angle[] = ['front', 'back']

/** The pantry runs newest first, so the left arrow goes to a later bag and the right to an earlier one. */
const DIARY_LABELS: NavLabels = { prev: 'Later bag', next: 'Earlier bag' }

/** Later / earlier bag and "4 of 19", on the same line as "Back to the Pantry", so it shows without scrolling. */
function TopBagNav({ nb, hrefFor, ref }: { nb: Neighbors; hrefFor: (e: EncyclopediaBag) => string; ref?: React.Ref<HTMLElement> }) {
  if (!nb.here) return null
  const link = (dir: 'prev' | 'next') => {
    const e = dir === 'prev' ? nb.prev : nb.next
    const left = dir === 'prev'
    const label = left ? DIARY_LABELS.prev : DIARY_LABELS.next
    if (!e) return <span aria-hidden className={`${LABEL} text-[0.62rem]! opacity-25 inline-flex items-center gap-1.5 ${left ? '' : 'flex-row-reverse'}`}>
      <FingerIcon dir={left ? 'left' : 'right'} className="h-3.5 shrink-0" />
      {label}
    </span>
    return (
      <Link
        to={hrefFor(e)}
        rel={dir}
        aria-label={`${label}: ${e.region ?? e.name}`}
        title={`${label}: ${e.region ?? e.name} (${left ? '←' : '→'} key)`}
        className={`group inline-flex items-center gap-1.5 ${left ? '' : 'flex-row-reverse'} ${LABEL} text-[0.62rem]! text-[var(--tj-red)] hover:underline underline-offset-4 ${FOCUS}`}
      >
        <FingerIcon dir={left ? 'left' : 'right'} className="h-3.5 shrink-0" />
        {label}
      </Link>
    )
  }
  return (
    <nav ref={ref} aria-label="Browse Parker’s bags" className="flex items-center gap-4">
      {link('prev')}
      <span className={`${LABEL} text-[0.62rem]! opacity-55 whitespace-nowrap`}>
        {nb.here.index} of {nb.here.total}
      </span>
      {link('next')}
    </nav>
  )
}

/** The Encyclopedia's photo model for this one bag, with Parker's photos in place of the catalog's when she has some. */
function diaryModel(bag: PantryBag, entry: EncyclopediaBag | undefined): Model | undefined {
  const base = buildModel(entry ?? ({ id: bag.slug, name: bag.name ?? bag.slug, type: 'standard' } as EncyclopediaBag))
  const first = base.items[0]
  if (!first) return undefined
  let item: Item = first
  if (bag.photos.length) {
    const map = inferAngleMap(bag.photos)
    const photos: Partial<Record<Angle, string>> = Object.keys(map).length ? map : { front: bag.photos[0] }
    const angles = ANGLE_ORDER.filter((a) => photos[a] && DIARY_ANGLES.includes(a))
    if (!angles.length) angles.push(ANGLE_ORDER.find((a) => photos[a]) ?? 'front')
    item = { ...first, photos, angles, thumb: photos[angles[0]] ?? '', sources: {}, fallbackSource: undefined, captions: entry?.design?.angleCaptions }
  } else {
    // Front and back only; a bag with neither keeps whatever side it has.
    const two = item.angles.filter((a) => DIARY_ANGLES.includes(a))
    if (two.length) item = { ...item, angles: two }
    else if (!item.angles.length) return undefined
  }
  return { ...base, items: [item], groups: [{ key: '0:', items: [item] }], single: true }
}

/** Neighbors in the Pantry's default order (newest first, the kinds of bag it shows): "4 of 19 Bags". */
function pantryNeighbors(pantry: PantryBag[], encyclopedia: EncyclopediaBag[], bag: PantryBag, visibility: CategoryVisibility): Neighbors {
  const byId = new Map(encyclopedia.map((e) => [e.id, e]))
  const list = pantry
    .map((b, i) => ({ b, i, e: b.encyclopediaId ? byId.get(b.encyclopediaId) : undefined }))
    .filter((x): x is { b: PantryBag; i: number; e: EncyclopediaBag } => !!x.e && (visibility[x.e.type] || x.b.slug === bag.slug))
    // Same sort as the Pantry's "newest": by date, ties left in the Pantry's own order.
    .sort((x, y) => new Date(y.b.dateAcquired).getTime() - new Date(x.b.dateAcquired).getTime() || x.i - y.i)
  const k = list.findIndex((x) => x.b.slug === bag.slug)
  if (k < 0) return {}
  return {
    here: { entry: list[k].e, section: list.length === 1 ? 'Bag' : 'Bags', index: k + 1, total: list.length },
    prev: list[k - 1]?.e,
    next: list[k + 1]?.e,
  }
}

function encyclopediaTypeLabel(entry: EncyclopediaBag | undefined): string {
  if (!entry) return 'Unencyclopediaed Bag'
  if (entry.type === 'state') return `${entry.state ?? 'State'} ★ State Bag`
  if (entry.type === 'special') return 'Special Edition'
  return 'Standard Bag'
}

function formatDate(iso: string): string {
  try {
    return parseLocalDate(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  } catch {
    return iso
  }
}

/* ──────────────────────── PIECES ──────────────────────── */

function LoadingState() {
  return (
    <main className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] flex items-center justify-center">
      <p className="italic opacity-50">Unpacking the bag…</p>
    </main>
  )
}

function NotLogged({ slug }: { slug?: string }) {
  return (
    <main className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] overflow-hidden">
      <CrumpleOverlay />
      <div className="relative z-10 max-w-2xl mx-auto px-6 py-16 text-center">
        <TopNav />
        <p className="font-[var(--tj-body)] tracking-[0.4em] text-xs uppercase font-semibold border border-[var(--tj-ink)] inline-block px-4 py-1.5 mb-6">
          Not Yet Logged
        </p>
        <h1
          className="text-[var(--tj-red)] text-6xl md:text-7xl leading-none"
          style={{ fontFamily: 'var(--tj-script)' }}
        >
          {slug ?? 'Unknown Bag'}
        </h1>
        <p className="italic mt-6 opacity-70">
          Parker hasn’t added this bag to the pantry yet. Browse the{' '}
          <Link to="/pantry" className="underline underline-offset-4">
            pantry
          </Link>{' '}
          to see what’s logged so far, or{' '}
          <Link to="/encyclopedia" className="underline underline-offset-4">
            the encyclopedia
          </Link>{' '}
          for every Trader Joe’s bag we know about.
        </p>
      </div>
    </main>
  )
}

/* Lighter crumple overlay, same as Pantry / Encyclopedia. */
function CrumpleOverlay() {
  return (
    <svg
      aria-hidden
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none mix-blend-multiply opacity-50"
    >
      <defs>
        <filter id="paperCrumpleBagDetail" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.015" numOctaves="3" seed="9" />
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
      <rect width="100%" height="100%" filter="url(#paperCrumpleBagDetail)" />
    </svg>
  )
}

/* Subtle paper grain inside the bag-display panel. */
