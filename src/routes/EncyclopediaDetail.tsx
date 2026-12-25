import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { EncyclopediaBag, PantryBag } from '../types'
import TopNav from '../TopNav'
import Footer from '../Footer'
import { useTitle } from '../useTitle'
import type { Angle } from '../bagPhotos'
import {
  type Item,
  type Model,
  type Neighbors,
  buildModel,
  countLabel,
  materialsLabel,
  neighbors,
  typeKicker,
  useSelection,
  yearSpan,
} from './encyclopedia/bag/model'
import { AboutText, AngleCaption, Credit, FOCUS, FingerIcon, HistoryText, LABEL, NUDGE_L, NoteCallout, SourcesList } from './encyclopedia/bag/ui'
import { AngleStrip, PhotoFrame } from './encyclopedia/bag/PhotoFrame'
import { ColorArrows, VersionShelf } from './encyclopedia/bag/VersionShelf'
import { EndBar, GUTTERED, MarginNav, useInView } from './encyclopedia/bag/BagNav'
import { SeeAllSheet, photoCount } from './encyclopedia/bag/SeeAllSheet'
import { PhotoDots } from './encyclopedia/bag/PhotoDots'
import landingStyles from './Landing.module.css'

const BASE = import.meta.env.BASE_URL

type LoadedData = {
  encyclopedia: EncyclopediaBag[]
  pantry: PantryBag[]
}

export default function EncyclopediaDetail() {
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<LoadedData | null>(null)

  useEffect(() => {
    Promise.all([
      fetch(`${BASE}data/encyclopedia.json`, { cache: 'no-cache' }).then((r) => r.json() as Promise<EncyclopediaBag[]>),
      fetch(`${BASE}data/pantry.json`, { cache: 'no-cache' }).then((r) => r.json() as Promise<PantryBag[]>),
    ])
      .then(([encyclopedia, pantry]) => setData({ encyclopedia, pantry }))
      .catch(() => setData({ encyclopedia: [], pantry: [] }))
  }, [])

  const titleEntry = data?.encyclopedia.find((c) => c.id === id)
  const seoDescription =
    titleEntry?.description ?? truncateForMeta(titleEntry?.design?.blurb)
  const canonicalUrl = id ? `https://kayleyseow.github.io/traderparkers/encyclopedia/${id}` : undefined
  const ogPhoto = (titleEntry?.referencePhotos ?? titleEntry?.variants?.[0]?.referencePhotos)?.[0]
  const ogImage = ogPhoto ? `https://kayleyseow.github.io/traderparkers/${ogPhoto}` : undefined
  const displayName = titleEntry?.region ?? titleEntry?.name ?? 'Bag'
  const missing = !!data && !titleEntry

  useTitle({
    title: missing ? 'No Such Tote' : displayName,
    noindex: missing || undefined,
    description: seoDescription,
    canonical: titleEntry ? canonicalUrl : undefined,
    og: titleEntry
      ? {
          title: `${displayName} · Trader Parker's`,
          description: seoDescription,
          url: canonicalUrl,
          image: ogImage,
        }
      : undefined,
    jsonLd: titleEntry
      ? {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: displayName,
          description: seoDescription,
          image: (titleEntry.referencePhotos ?? titleEntry.variants?.[0]?.referencePhotos)?.map(
            (p) => `https://kayleyseow.github.io/traderparkers/${p}`,
          ),
          brand: { '@type': 'Brand', name: "Trader Joe's" },
          category: 'Reusable shopping bag',
        }
      : undefined,
  })

  const entry = titleEntry
  const model = useMemo(() => (entry ? buildModel(entry) : undefined), [entry])
  const nb = useMemo(() => (data && entry ? neighbors(data.encyclopedia, entry.id) : {}), [data, entry])

  if (!data) return <LoadingState />
  if (!entry || !model) return <NotInEncyclopedia id={id} bags={data.encyclopedia} />

  const ownedBag = data.pantry.find((b) => b.encyclopediaId === entry.id)

  return (
    <main className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] overflow-x-clip">
      <CrumpleOverlay />
      <BagPage key={entry.id} model={model} nb={nb} ownedBag={ownedBag} />
      <div className="relative z-10">
        <Footer />
      </div>
    </main>
  )
}

/* ──────────────────────── VIEW ──────────────────────── */

// The frame's width is capped by the window height so the whole photo (and what sits under it) always fits on screen.
const FRAME_SIZING = 'max-w-[min(260px,calc((100svh-13rem)*var(--ar)))] md:max-w-[min(520px,calc((100vh-26.5rem)*var(--ar)))]'

function BagPage({ model, nb, ownedBag }: { model: Model; nb: Neighbors; ownedBag: PantryBag | undefined }) {
  const { entry } = model
  const { item, angle, select, setAngle, stepAngle } = useSelection(model)
  useIdleTour(model, item, select)
  const photoCol = useRef<HTMLDivElement>(null)
  const stickyTop = useCenteredTop(photoCol)
  const endBar = useRef<HTMLElement>(null)
  const barInView = useInView(endBar)
  const sheet = useRef<HTMLDialogElement>(null)
  const seeAllBtn = useRef<HTMLButtonElement>(null)
  const showSeeAll = !model.single || (item?.angles.length ?? 0) > 1

  const facts: [string, string][] = []
  if (entry.type === 'state' && entry.region) facts.push(['State', entry.state ?? ''])
  const released = item?.released ?? yearSpan(model)
  if (released) facts.push(['Released', released])
  const mat = materialsLabel(entry)
  if (mat) facts.push(['Material', mat])
  const cnt = countLabel(model)
  if (cnt) facts.push(['Versions', cnt])
  if (item?.itemNo) facts.push(['Item no.', item.itemNo])
  if (item?.price) facts.push(['Price', item.price])
  if (entry.retired) facts.push(['Status', 'Retired'])

  return (
    <div className={`relative z-10 max-w-6xl ${GUTTERED} mx-auto px-4 md:px-8 pt-6 pb-16`}>
      <div className="[&>nav]:mb-4 md:[&>nav]:mb-5">
        <TopNav />
      </div>

      <Link
        to="/encyclopedia"
        state={{ restorePlace: true }}
        className={`${LABEL} group inline-flex items-center gap-2 min-h-11 -mt-2 opacity-65 hover:opacity-100 hover:text-[var(--tj-red)] transition-colors ${FOCUS}`}
      >
        <FingerIcon dir="left" className={`h-3 opacity-80 ${NUDGE_L}`} />
        Back to the Encyclopedia
      </Link>

      <header className="mt-4 md:mt-6">
        <p className={`${LABEL} opacity-60`}>{typeKicker(entry)}</p>
        <h1 className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-0">
          <span className="text-[var(--tj-red)] text-[2.1rem] md:text-5xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
            {model.displayName}
          </span>
          {entry.design?.subtitle && <span className="sr-only">, </span>}
          {entry.design?.subtitle && (
            <span className="font-[var(--tj-body)] italic text-sm md:text-lg opacity-75">{entry.design.subtitle}</span>
          )}
        </h1>
      </header>

      <div className="mt-3 md:mt-6 grid md:grid-cols-12 gap-x-12 gap-y-6">
        {/* Left: the photo */}
        <div className="md:col-span-7">
          <div ref={photoCol} style={{ top: stickyTop }} className="md:sticky flex flex-col items-center">
            {item && <PhotoFrame model={model} item={item} angle={angle} onStep={stepAngle} className={FRAME_SIZING} />}
            {item && <PhotoDots item={item} angle={angle} />}
            {item && <AngleStrip item={item} angle={angle} onPick={setAngle} />}
            {item && <AngleCaption item={item} angle={angle} className="mt-3 text-center max-w-md" />}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              {item && <Credit item={item} angle={angle} />}
              {showSeeAll && (
                <button
                  ref={seeAllBtn}
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => sheet.current?.showModal()}
                  className={`${LABEL} min-h-11 px-2 underline underline-offset-4 decoration-[var(--tj-ink)]/40 hover:text-[var(--tj-red)] ${FOCUS}`}
                >
                  See all {photoCount(model)} photos
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: the record */}
        <div className="md:col-span-5 flex flex-col gap-7">
          {!model.single && item && (
            <section aria-label={`Choose ${model.noun === 'Color' ? 'a color' : 'an edition'}`}>
              <div className="flex items-center justify-between gap-4 mb-3">
                <p className="font-[var(--tj-body)] text-sm" aria-live="polite">
                  <span className="opacity-60">{model.noun}:</span> <span className="font-semibold">{item.name}</span>
                  {item.group && item.group !== item.name && <span className="opacity-60"> · {item.group}</span>}
                </p>
                <ColorArrows model={model} item={item} onPick={(i) => select(i)} />
              </div>
              <VersionShelf model={model} selected={item} onSelect={(i) => select(i)} />
              {item.description && (
                <p className="mt-4 text-sm leading-relaxed bg-[var(--tj-cream-dark)]/60 border-l-4 border-[var(--tj-red)] pl-3 pr-2 py-2">
                  {item.description}
                </p>
              )}
            </section>
          )}

          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-sm border-y border-[var(--tj-ink)]/30 py-3">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className={`${LABEL} opacity-55 self-center`}>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
            {ownedBag && (
              <div className="contents">
                <dt className={`${LABEL} opacity-55 self-center`}>Also in</dt>
                <dd>
                  <Link to={`/bags/${ownedBag.slug}`} className="underline underline-offset-4 hover:text-[var(--tj-red)]">
                    Parker’s pantry →
                  </Link>
                </dd>
              </div>
            )}
          </dl>

          <NoteCallout entry={entry} />
          <AboutText entry={entry} />
          <HistoryText entry={entry} />
          <SourcesList entry={entry} />
        </div>
      </div>

      <EndBar nb={nb} ref={endBar} />
      <MarginNav nb={nb} visible={!barInView} />

      {showSeeAll && item && (
        <SeeAllSheet
          ref={sheet}
          model={model}
          selected={item}
          angle={angle}
          onPick={(v, a) => {
            select(v, a)
            sheet.current?.close()
          }}
          onClosed={() => seeAllBtn.current?.focus()}
        />
      )}
    </div>
  )
}

const IDLE_MS = 4000
const STEP_MS = 2500

/**
 * While nobody is touching the page, slowly flip through the bag's versions.
 * Pointer movement, scrolling or a touch pauses it; it resumes after IDLE_MS of quiet.
 * A click or key press ends it for the rest of the visit to this bag.
 */
function useIdleTour(model: Model, item: Item | undefined, select: (i: Item, a?: Angle) => void) {
  const itemRef = useRef(item)
  itemRef.current = item
  const selectRef = useRef(select)
  selectRef.current = select
  useEffect(() => {
    if (model.items.length < 2) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let last = Date.now()
    let lastStep = 0
    let done = false
    const touch = () => {
      last = Date.now()
    }
    const end = () => {
      done = true
    }
    const quiet = ['pointermove', 'wheel', 'scroll', 'touchstart'] as const
    const firm = ['pointerdown', 'keydown'] as const
    quiet.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    firm.forEach((e) => window.addEventListener(e, end, { passive: true }))
    const timer = window.setInterval(() => {
      const now = Date.now()
      if (done || document.visibilityState !== 'visible') return
      if (now - last < IDLE_MS || now - lastStep < STEP_MS) return
      const items = model.items
      const next = items[(items.indexOf(itemRef.current!) + 1) % items.length]
      lastStep = now
      selectRef.current(next, next.angles.includes('front') ? 'front' : next.angles[0])
    }, 250)
    return () => {
      window.clearInterval(timer)
      quiet.forEach((e) => window.removeEventListener(e, touch))
      firm.forEach((e) => window.removeEventListener(e, end))
    }
  }, [model])
}

/** Sticky `top` that holds the photo column vertically centered in the window while scrolling. */
function useCenteredTop(ref: React.RefObject<HTMLElement | null>) {
  const [top, setTop] = useState('1.5rem')
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => setTop(`max(1.5rem, calc(50vh - ${el.offsetHeight / 2}px))`)
    const ro = new ResizeObserver(update)
    ro.observe(el)
    update()
    return () => ro.disconnect()
  }, [ref])
  return top
}

/* ──────────────────────── PIECES ──────────────────────── */

function LoadingState() {
  return (
    <main className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] flex items-center justify-center">
      <p className="italic opacity-50">Pulling the encyclopedia entry…</p>
    </main>
  )
}

function NotInEncyclopedia({ id, bags }: { id?: string; bags: EncyclopediaBag[] }) {
  const matches = id ? closestBags(id, bags) : []
  const scanned = (id ?? 'unknown').slice(0, 40)
  return (
    <main className="relative min-h-screen flex flex-col bg-[var(--tj-cream)] text-[var(--tj-ink)] overflow-hidden">
      <CrumpleOverlay />
      <div className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-6 pt-6 md:pt-8">
        <TopNav />

        <div className="max-w-2xl mx-auto">
          <header className="text-center mb-10">
            <p className="font-[var(--tj-body)] tracking-[0.4em] text-xs uppercase font-semibold border border-[var(--tj-ink)] inline-block px-4 py-1.5 mb-6">
              Bag 404
            </p>
            <h1 className="text-[var(--tj-red)] text-6xl md:text-7xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
              No Such Tote
            </h1>
            <p className="font-[var(--tj-body)] italic text-base md:text-lg mt-4 max-w-xl mx-auto opacity-75">
              {matches.length
                ? 'That one didn’t scan, but a few look awfully familiar.'
                : 'We rang it up twice. The register has never heard of it.'}
            </p>
            <div className="mx-auto mt-6 h-px w-32 bg-[var(--tj-ink)]/40" />
          </header>

          {/* Receipt: the mistyped link rings up as a void, the closest bags as the line items. */}
          <div className="bg-[var(--tj-kraft)] border-2 border-[var(--tj-ink)] p-6 md:p-8 mb-10 font-mono text-sm shadow-[4px_4px_0_0_var(--tj-ink)]">
            <p className="tracking-[0.3em] text-center text-xs uppercase font-bold mb-4">✱ ✱ ✱  Encyclopedia Register  ✱ ✱ ✱</p>
            <p className="flex justify-between gap-4 border-b border-dashed border-[var(--tj-ink)]/40 pb-3 mb-3">
              <span className="truncate">
                SCAN <span className="italic">{scanned}</span>
              </span>
              <span className="shrink-0 font-bold text-[var(--tj-red)]">VOID</span>
            </p>
            {matches.length > 0 ? (
              <>
                <p id="did-you-mean" className="tracking-[0.2em] text-xs uppercase font-bold mb-2">
                  Did you mean
                </p>
                <ul aria-labelledby="did-you-mean" className="space-y-1">
                  {matches.map((b, i) => (
                    <li key={b.id}>
                      <Link
                        to={`/encyclopedia/${b.id}`}
                        className={`group flex items-baseline gap-2 py-1 hover:text-[var(--tj-red)] ${FOCUS}`}
                      >
                        <span className="opacity-60 tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                        <span className="underline underline-offset-4 decoration-[var(--tj-ink)]/40 group-hover:decoration-[var(--tj-red)]">
                          {(b.region ?? b.name).toUpperCase()}
                        </span>
                        {b.design?.subtitle && <span className="hidden sm:inline italic opacity-70 truncate">{b.design.subtitle}</span>}
                        <span aria-hidden className="flex-1 border-b border-dotted border-[var(--tj-ink)]/40 translate-y-[-0.25em]" />
                        <span className="shrink-0">{b.year ?? '—'}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <ul className="space-y-1.5 italic">
                <li>☐ Every state bag, coast to coast</li>
                <li>☐ The mystery pack (it was a mystery)</li>
                <li>☐ Inside a bag, inside a bag</li>
                <li>☐ Behind the canvas tote display</li>
                <li>☐ The cooler bag, just in case</li>
              </ul>
            )}
            <p className="tracking-[0.3em] text-center text-xs uppercase font-bold mt-5 pt-4 border-t border-dashed border-[var(--tj-ink)]/40">
              {matches.length ? 'Thank you for shopping the encyclopedia' : 'Subtotal: one missing bag'}
            </p>
          </div>

          <div className="text-center space-y-6 mb-6">
            <p className="font-serif italic text-base opacity-75">Every real bag is still on the shelf.</p>
            <div className={`${landingStyles.ctaRow} mx-auto`}>
              <Link className={`${landingStyles.cta} ${landingStyles.ctaGhost}`} to="/encyclopedia">
                Enter the Encyclopedia
              </Link>
              <Link className={`${landingStyles.cta} ${landingStyles.ctaGhost}`} to="/pantry">
                Peruse Parker's Pantry
              </Link>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </main>
  )
}

const squash = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '')
const words = (s: string) => s.toLowerCase().normalize('NFD').split(/[^a-z0-9]+/).filter((w) => w.length > 1)

function editDistance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

/** Up to three bags whose ID, name or nickname looks like the mistyped link, best first. */
function closestBags(id: string, bags: EncyclopediaBag[]) {
  const q = squash(id)
  const qWords = words(id)
  if (!q) return []
  const scored = bags.map((b) => {
    const names = [b.id, b.name, b.region, b.design?.subtitle, b.region && `${b.region} ${b.name}`].filter(Boolean) as string[]
    let best = 0
    for (const n of names) {
      const t = squash(n)
      if (!t) continue
      const spelling = 1 - editDistance(q, t) / Math.max(q.length, t.length)
      const tWords = words(n)
      const shared = qWords.filter((w) => tWords.some((x) => x === w || (Math.min(w.length, x.length) > 3 && (x.startsWith(w) || w.startsWith(x))))).length
      // Every word of the link found in the name counts almost as much as a near-exact spelling.
      const overlap = qWords.length ? (0.9 * shared) / qWords.length : 0
      best = Math.max(best, spelling, overlap)
    }
    return { b, best }
  })
  const ranked = scored.filter((s) => s.best >= 0.55).sort((x, y) => y.best - x.best)
  const top = ranked[0]?.best ?? 0
  // Only offer runners-up that are nearly as good as the best match.
  return ranked.filter((s) => s.best >= top - 0.15).slice(0, 3).map((s) => s.b)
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
        <filter id="paperCrumpleEncyclopediaDetail" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.015" numOctaves="3" seed="13" />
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
      <rect width="100%" height="100%" filter="url(#paperCrumpleEncyclopediaDetail)" />
    </svg>
  )
}

/** Cuts a long blurb to a meta-description-friendly length at a word boundary. */
function truncateForMeta(s: string | undefined, max = 155): string | undefined {
  if (!s) return undefined
  const trimmed = s.trim()
  if (trimmed.length <= max) return trimmed
  return trimmed.slice(0, max).replace(/\s+\S*$/, '').trim() + '…'
}
