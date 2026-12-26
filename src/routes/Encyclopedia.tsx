import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import UsMap from '../UsMap'
import { CITY_POINTS } from '../map/geometry'
import SeeOnMap from './encyclopedia/SeeOnMap'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router'
import type { BagType, EncyclopediaBag, PantryBag, Store } from '../types'
import { US_LOCALES } from '../usLocales'
import {
  ANGLE_ORDER,
  defaultReferencePhotos,
  inferAngleMap,
  photoUrl,
} from '../bagPhotos'
import TopNav from '../TopNav'
import Footer from '../Footer'
import SuggestForm from './encyclopedia/SuggestForm'
import DictionaryView, { dictionaryScrubberItems } from './encyclopedia/DictionaryView'
import SectionHeader from './encyclopedia/SectionHeader'
import AlphabetScrubber, { type ScrubberItem } from './encyclopedia/AlphabetScrubber'
import {
  NON_LOCATION_SECTIONS,
  SPECIAL_MATERIAL_GROUPS,
  SPECIAL_OTHER_GROUP,
  STATES_SECTION,
  SUGGEST_SECTION,
} from './encyclopedia/sections'
import { useTitle } from '../useTitle'

const BASE = import.meta.env.BASE_URL
const NO_BAGS: PantryBag[] = []
const NOOP = () => {}
export const MAP_SECTION_ID = 'coast-to-coast'
const STATE_BAGS_ID = 'state-bags'
const NO_STORES = new Map<string, Store>()

type EncyclopediaView = 'gallery' | 'dictionary'
const VIEW_STORAGE_KEY = 'encyclopedia-view'
const PLACE_STORAGE_KEY = 'encyclopedia-place'

type SavedPlace = { view: EncyclopediaView; bagId: string; offset: number; scrollY: number; entryKey: string }

function readSavedPlace(): SavedPlace | null {
  try {
    const raw = sessionStorage.getItem(PLACE_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as SavedPlace) : null
  } catch {
    return null
  }
}

// A fresh page load also counts as a POP with the default key, so only trust POP after an in-app visit.
let openedThisPageLoad = false

function placeToRestore(viaBackLink: boolean, isPop: boolean, entryKey: string): SavedPlace | null {
  const place = readSavedPlace()
  if (!place) return null
  if (viaBackLink) return place
  return openedThisPageLoad && isPop && place.entryKey === entryKey ? place : null
}

export default function Encyclopedia() {
  useTitle({
    title: 'Encyclopedia',
    description:
      "Every known Trader Joe's reusable tote — state-themed, special editions, and the standard lineup, with photos and design notes for each.",
    canonical: 'https://kayleyseow.github.io/traderparkers/encyclopedia',
    og: {
      title: "Encyclopedia · Trader Parker's Bag Bazaar",
      description:
        "Every known Trader Joe's reusable tote — state, special, and standard designs.",
      url: 'https://kayleyseow.github.io/traderparkers/encyclopedia',
    },
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: "Trader Parker's Bag Bazaar — Encyclopedia",
      description:
        "Every known Trader Joe's reusable tote — state, special, and standard designs.",
      url: 'https://kayleyseow.github.io/traderparkers/encyclopedia',
      isPartOf: { '@id': 'https://kayleyseow.github.io/traderparkers/#website' },
    },
  })
  const [rawEncyclopedia, setRawEncyclopedia] = useState<EncyclopediaBag[] | null>(null)
  const [pantry, setPantry] = useState<PantryBag[]>([])
  const location = useLocation()
  const navigationType = useNavigationType()
  const navigate = useNavigate()
  // Coming back from a bag page (its back link, or the browser back button) returns to the bag you clicked.
  const returningPlace = useRef<SavedPlace | null>(
    typeof window === 'undefined'
      ? null
      : placeToRestore(
          !!(location.state as { restorePlace?: boolean } | null)?.restorePlace,
          navigationType === 'POP',
          location.key,
        ),
  )
  const [view, setView] = useState<EncyclopediaView>(() => {
    if (typeof window === 'undefined') return 'gallery'
    if (returningPlace.current) return returningPlace.current.view
    const stored = localStorage.getItem(VIEW_STORAGE_KEY)
    return stored === 'dictionary' ? 'dictionary' : 'gallery'
  })

  useEffect(() => {
    openedThisPageLoad = true
  }, [])

  useEffect(() => {
    localStorage.setItem(VIEW_STORAGE_KEY, view)
  }, [view])

  // Sections render after the async fetch resolves, by which time the browser
  // has long given up on the initial hash scroll. Re-apply it once the data
  // (and a view switch) settles so /encyclopedia#standard etc. work as links.
  useEffect(() => {
    if (rawEncyclopedia === null) return
    const hash = window.location.hash.slice(1)
    if (!hash) return
    requestAnimationFrame(() => {
      document.getElementById(hash)?.scrollIntoView({ block: 'start' })
    })
  }, [rawEncyclopedia, view])

  useEffect(() => {
    const place = returningPlace.current
    if (rawEncyclopedia === null || !place) return
    // The browser keeps link state across reloads; drop it so a reload doesn't restore this spot again.
    if ((location.state as { restorePlace?: boolean } | null)?.restorePlace) {
      navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null })
    }
    const restore = () => {
      const el = place.bagId ? document.getElementById(`bag-${place.bagId}`) : null
      const top = el ? el.getBoundingClientRect().top + window.scrollY - place.offset : place.scrollY
      window.scrollTo({ top, left: 0, behavior: 'instant' as ScrollBehavior })
    }
    // The layout above the bag keeps settling for a moment, so hold the bag in place until it does.
    const until = performance.now() + 1000
    let frame = 0
    const cancel = () => cancelAnimationFrame(frame)
    // Done for good once it settles or you scroll yourself; a re-run (the list reloading) starts it over.
    const finish = () => {
      cancel()
      returningPlace.current = null
    }
    const hold = () => {
      restore()
      if (performance.now() < until) frame = requestAnimationFrame(hold)
      else finish()
    }
    frame = requestAnimationFrame(hold)
    const opts = { once: true, passive: true } as const
    window.addEventListener('wheel', finish, opts)
    window.addEventListener('touchstart', finish, opts)
    window.addEventListener('keydown', finish, opts)
    return () => {
      cancel()
      window.removeEventListener('wheel', finish)
      window.removeEventListener('touchstart', finish)
      window.removeEventListener('keydown', finish)
    }
  }, [rawEncyclopedia])

  const rememberPlace = (e: React.MouseEvent) => {
    const link = (e.target as HTMLElement).closest('a[href*="/encyclopedia/"]')
    if (!link) return
    const card = link.closest<HTMLElement>('[id^="bag-"]')
    const place: SavedPlace = {
      view,
      bagId: card ? card.id.slice('bag-'.length) : '',
      offset: card ? card.getBoundingClientRect().top : 0,
      scrollY: window.scrollY,
      entryKey: location.key,
    }
    try {
      sessionStorage.setItem(PLACE_STORAGE_KEY, JSON.stringify(place))
    } catch {
      /* private mode: back just lands at the top */
    }
  }

  useEffect(() => {
    Promise.all([
      fetch(`${BASE}data/encyclopedia.json`, { cache: 'no-cache' }).then((r) => r.json() as Promise<EncyclopediaBag[]>),
      fetch(`${BASE}data/pantry.json`, { cache: 'no-cache' }).then((r) => r.json() as Promise<PantryBag[]>),
    ])
      .then(([cat, col]) => {
        setRawEncyclopedia(cat)
        setPantry(col)
      })
      .catch(() => setRawEncyclopedia([]))
  }, [])

  // Encyclopedia always shows every bag — the visibility toggle in admin
  // Settings only affects the Pantry stats row and the Log-a-Bag picker.
  const encyclopedia = rawEncyclopedia

  const ownedByEncyclopediaId = useMemo(() => {
    const map = new Map<string, PantryBag>()
    for (const bag of pantry) {
      if (bag.encyclopediaId) map.set(bag.encyclopediaId, bag)
    }
    return map
  }, [pantry])

  const byState = useMemo(() => {
    const map = new Map<string, EncyclopediaBag[]>()
    if (!encyclopedia) return map
    for (const bag of encyclopedia) {
      if (bag.type !== 'state' || !bag.stateCode) continue
      const list = map.get(bag.stateCode) ?? []
      list.push(bag)
      map.set(bag.stateCode, list)
    }
    return map
  }, [encyclopedia])

  const byType = useMemo(() => {
    const map = new Map<BagType, EncyclopediaBag[]>()
    if (!encyclopedia) return map
    for (const bag of encyclopedia) {
      if (bag.type === 'state') continue
      const list = map.get(bag.type) ?? []
      list.push(bag)
      map.set(bag.type, list)
    }
    return map
  }, [encyclopedia])

  const statesWithBags = useMemo(
    () => US_LOCALES.filter((l) => l.code !== 'DC' && byState.has(l.code)).length,
    [byState],
  )
  const hasDistrict = byState.has('DC')
  const totalKnownBags = encyclopedia?.length ?? 0
  const specialCount = encyclopedia?.filter((b) => b.type === 'special').length ?? 0
  // Bags named for a single city (Chicago, Boston, Portland, ...), the ones ringed on the map.
  const cityCount = (encyclopedia ?? []).filter((b) => b.id in CITY_POINTS).length

  const galleryScrubberItems = useMemo<ScrubberItem[]>(() => {
    if (!encyclopedia) return []
    const items: ScrubberItem[] = []
    if (byState.size > 0) {
      items.push({
        id: STATES_SECTION.id,
        label: STATES_SECTION.scrubberLabel ?? STATES_SECTION.label,
        kind: 'section',
      })
      items.push({ id: MAP_SECTION_ID, label: 'Map', kind: 'letter' })
      items.push({ id: STATE_BAGS_ID, label: 'Bags', kind: 'letter' })
    }
    for (const sec of NON_LOCATION_SECTIONS) {
      const list = byType.get(sec.type)
      if (!list || list.length === 0) continue
      items.push({
        id: sec.id,
        label: sec.scrubberLabel ?? sec.label,
        kind: 'section',
      })
      if (sec.type === 'special') {
        const matchedIds = new Set<string>()
        for (const g of SPECIAL_MATERIAL_GROUPS) {
          const gb = list.filter((b) => b.materials?.[0] === g.material)
          if (gb.length === 0) continue
          items.push({ id: g.id, label: g.scrubberLabel, kind: 'letter' })
          for (const b of gb) matchedIds.add(b.id)
        }
        const leftover = list.filter((b) => !matchedIds.has(b.id))
        if (leftover.length > 0) {
          items.push({
            id: SPECIAL_OTHER_GROUP.id,
            label: SPECIAL_OTHER_GROUP.scrubberLabel,
            kind: 'letter',
          })
        }
      }
    }
    items.push({
      id: SUGGEST_SECTION.id,
      label: SUGGEST_SECTION.scrubberLabel ?? SUGGEST_SECTION.label,
      kind: 'section',
    })
    return items
  }, [encyclopedia, byState, byType])

  const encyclopediaById = useMemo(() => new Map((encyclopedia ?? []).map((b) => [b.id, b])), [encyclopedia])

  // Switching views keeps your place: remember the bag nearest the top of the
  // screen and bring the same bag back into view in the other layout.
  const keepPlaceRef = useRef<string | null>(null)
  // Cross-fade between views: fade the list out, swap and move (unseen) to the same
  // bag, then fade the other view in, so the switch never flashes or long-scrolls.
  const [viewFading, setViewFading] = useState(false)
  // The side index follows the view you picked right away (the list itself cross-fades after).
  const [navView, setNavView] = useState<EncyclopediaView>(view)
  useEffect(() => setNavView(view), [view])
  const dictScrubberItems = useMemo(
    () => (encyclopedia ? dictionaryScrubberItems(encyclopedia, true) : []),
    [encyclopedia],
  )
  const switchView = (v: EncyclopediaView) => {
    if (v === view || viewFading) return
    const bags = [...document.querySelectorAll<HTMLElement>('[id^="bag-"]')]
    const top = bags.find((el) => el.getBoundingClientRect().top >= 40)
    keepPlaceRef.current = top && top.getBoundingClientRect().top < window.innerHeight ? top.id : null
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setView(v)
      return
    }
    setNavView(v)
    setViewFading(true)
    window.setTimeout(() => setView(v), 200)
  }
  useEffect(() => {
    const id = keepPlaceRef.current
    keepPlaceRef.current = null
    requestAnimationFrame(() => {
      if (id) document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior })
      requestAnimationFrame(() => setViewFading(false))
    })
  }, [view])

  // Phones have no side index, so a small switch pins to the bottom once the big one scrolls away.
  const toggleRef = useRef<HTMLDivElement>(null)
  const [toggleGone, setToggleGone] = useState(false)
  // How far the pinned switch rises so it stops just above the footer instead of covering it.
  const [pillLift, setPillLift] = useState(0)
  useEffect(() => {
    const check = () => {
      const el = toggleRef.current
      setToggleGone(Boolean(el && el.getBoundingClientRect().bottom < 0))
      const footer = document.querySelector('footer[role="contentinfo"]')
      setPillLift(footer ? Math.max(0, Math.round(window.innerHeight - footer.getBoundingClientRect().top)) : 0)
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
    }
  }, [encyclopedia])

  // The reverse trip: scroll up to the map and light that bag's sticker and state.
  const [mapFlash, setMapFlash] = useState<{ id: string; n: number }>()
  const seeOnMap = (id: string) => {
    const section = document.getElementById('us-map-heading')?.closest('section')
    if (!section) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Blink only once the scroll has landed, so the first blinks aren't missed mid-scroll.
    let fired = false
    const fire = () => {
      if (fired) return
      fired = true
      window.removeEventListener('scrollend', fire)
      setMapFlash((f) => ({ id, n: (f?.n ?? 0) + 1 }))
    }
    window.addEventListener('scrollend', fire, { once: true })
    section.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    // Fallbacks: browsers without scrollend, or when the map is already in place and nothing scrolls.
    window.setTimeout(fire, reduce ? 0 : 1400)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (Math.abs(section.getBoundingClientRect().top) < 2) fire()
    }))
  }

  // Map footnotes: scroll to the bag's card (gallery) or row (dictionary) and flash it.
  const jumpToBag = (id: string) => {
    const el = document.getElementById(`bag-${id}`)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
    el.classList.remove('bag-flash')
    void el.offsetWidth
    el.classList.add('bag-flash')
    window.setTimeout(() => el.classList.remove('bag-flash'), 3400)
  }

  // The map lives under the States & Cities heading in both views, with Lady
  // Liberty in the margin pointing at it.
  const mapBlock = encyclopedia ? (
    <div className="relative mt-8">
            <aside
              aria-hidden
              className="group/liberty hidden 2xl:block absolute -left-[17rem] top-1/2 -translate-y-1/2 w-[16rem] select-none"
            >
              <img
                src={`${BASE}decor/spots/people/lady-liberty.svg`}
                alt=""
                className="w-full h-auto opacity-50 group-hover/liberty:opacity-100 transition-opacity duration-300"
              />
              <div className="mt-2 flex items-center gap-1.5 justify-start opacity-0 group-hover/liberty:opacity-100 transition-opacity duration-500">
                <span className="h-px w-0 group-hover/liberty:w-4 bg-[var(--tj-ink)]/60 shrink-0 transition-[width] duration-500" />
                <span className="font-[var(--tj-body)] italic tracking-[0.06em] text-[0.7rem] whitespace-nowrap opacity-80">
                  Life, liberty, and the pursuit of bags.
                </span>
              </div>
            </aside>
      <UsMap
        catalog
        stickers
        title="Coast to Coast"
        bags={NO_BAGS}
        stores={NO_STORES}
        encyclopediaById={encyclopediaById}
        onPickBag={jumpToBag}
        flash={mapFlash}
        sectionId={MAP_SECTION_ID}
        bordered={false}
        banner
      />
      {/* The full atlas: every bag and store, with layers, tours and stats. */}
      <p className="mt-3 text-center">
        <Link
          to="/map"
          className="font-[var(--tj-body)] tracking-[0.22em] text-[0.65rem] uppercase font-semibold underline-offset-4 hover:underline opacity-75 hover:opacity-100 hover:text-[var(--tj-red)]"
        >
          Open the full map <span aria-hidden>→</span>
        </Link>
      </p>
    </div>
  ) : null

  return (
    <main
      id="encyclopedia"
      onClickCapture={rememberPlace}
      className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] px-6 pt-6 md:pt-8 overflow-hidden"
    >
      <CrumpleOverlay />

      <div className="relative z-10 max-w-6xl mx-auto">
        {/* Wide-screen marginalia. Hidden below 2xl; on wider viewports they hang
            off the content column into the empty page margins. */}

        {/* Gallery-only marginalia: Victorian-figure spot illustrations
            sprinkled down the page. Each fades up on hover with a caption. */}
        {view === 'gallery' && (
          <>
            {/* Poly subgroup (largest, first inside Special Editions) */}
            <GalleryFigure file="spots/people/lady-with-bird-color.svg" caption="Sweet bag-nothings." side="right" anchor="special-polypropylene" offset={4} size="lg" />
            {/* Jute subgroup */}
            <GalleryFigure file="spots/people/girl-with-chrysanthemums.svg" caption="Caught the bag-quet." side="left" anchor="special-jute" offset={-380} size="xl" />
            {/* Canvas subgroup */}
            <GalleryFigure
              file="spots/people/letter-lady-color.svg"
              side="right"
              anchor="special-jute"
              offset={320}
              caption={
                <span className="block text-right leading-snug">
                  Dearest canvas,
                  <br />
                  You complete me.
                  <br />
                  Sealed with a bag.
                  <br />
                  P.S. See you at checkout.
                </span>
              }
            />
            {/* Standard Bags section */}
            <GalleryFigure file="spots/people/little-girl-petticoat-fan-color.svg" caption="Fan-cy bag." side="left" anchor="special-canvas" offset={493} />
          </>
        )}

        <TopNav />

        <header className="text-center mb-10">
          <p className="font-[var(--tj-body)] tracking-[0.4em] text-xs uppercase font-semibold border border-[var(--tj-ink)] inline-block px-4 py-1.5 mb-6">
            The Bag Encyclopedia
          </p>
          <h1
            className="text-[var(--tj-red)] text-6xl md:text-7xl leading-none"
            style={{ fontFamily: 'var(--tj-script)' }}
          >
            Every. Single. Bag.
          </h1>
          <p className="font-[var(--tj-body)] italic text-base md:text-lg mt-4 max-w-xl mx-auto opacity-75">
            Trader Joe's regional totes — the ones in the wild, waiting to be found.
            This list is hand-curated, so almost certainly incomplete and probably
            wrong about a few. Spot something off?{' '}
            <a
              href="#suggest"
              className="underline underline-offset-2 hover:text-[var(--tj-red)] transition-colors"
            >
              Tell the Captain.
            </a>
          </p>
          <div className="mx-auto mt-6 h-px w-32 bg-[var(--tj-ink)]/40" />
        </header>

        {encyclopedia === null ? (
          <p className="text-center italic opacity-50 py-20">Sorting the encyclopedia…</p>
        ) : (
          <>
            <div className="flex items-center justify-center flex-wrap gap-x-5 md:gap-x-8 gap-y-4 mb-8 font-[var(--tj-body)] tracking-[0.25em] text-[0.8rem] uppercase font-semibold">
              <span>
                <StatNumeral>{totalKnownBags}</StatNumeral>
                bags known
              </span>
              <StatStar />
              <span>
                <StatNumeral>{statesWithBags}</StatNumeral>
                states
                {hasDistrict && (
                  <>
                    {' + '}
                    <StatNumeral className="mx-2">1</StatNumeral>
                    district
                  </>
                )}
                {cityCount > 0 && (
                  <>
                    {' + '}
                    <StatNumeral className="mx-2">{cityCount}</StatNumeral>
                    {cityCount === 1 ? 'city' : 'cities'}
                  </>
                )}
              </span>
              <StatStar />
              <span>
                <StatNumeral>{specialCount}</StatNumeral>
                special editions
              </span>
            </div>

            {/* Heavy rule: everything below is the collection itself. */}
            <div aria-hidden className="h-[3px] bg-[var(--tj-ink)] mb-8" />


            <div ref={toggleRef}>
              <ViewToggle view={view} onChange={switchView} />
            </div>
            {toggleGone && <PhoneViewPill view={view} onChange={switchView} lift={pillLift} />}

            {/* One side index for both views, outside the fade, so it never leaves the screen. */}
            <AlphabetScrubber
              items={navView === 'dictionary' && dictScrubberItems.length ? dictScrubberItems : galleryScrubberItems}
              viewSwitch={{ view: navView, onChange: switchView }}
            />
            <div
              className="transition-opacity duration-200 ease-out"
              style={viewFading ? { opacity: 0 } : undefined}
            >
            {view === 'dictionary' ? (
              <DictionaryView
                bags={encyclopedia}
                ownedByEncyclopediaId={ownedByEncyclopediaId}
                onSeeOnMap={seeOnMap}
                onScrubberItems={NOOP}
                statesIntro={mapBlock}
              />
            ) : (
              <div className="relative md:pr-20">
                {(() => {
                  const stateBags = US_LOCALES.filter((locale) => byState.has(locale.code))
                    .flatMap((locale) => byState.get(locale.code)!)
                  if (stateBags.length === 0) return null
                  return (
                    <section>
                      <SectionHeader
                        id={STATES_SECTION.id}
                        label={STATES_SECTION.label}
                        count={stateBags.length}
                        blurb={STATES_SECTION.blurb}
                        ornament={sectionOrnament(STATES_SECTION.ornamentFile, STATES_SECTION.ornamentClass)}
                        first
                      />
                      {mapBlock}
                      <MaterialSubheading id={STATE_BAGS_ID} label="Bags" count={stateBags.length} />
                      <ul className={GALLERY_GRID}>
                        {stateBags.map((bag) => (
                          <li key={bag.id} id={`bag-${bag.id}`} className="relative scroll-mt-24">
                            <GalleryCard bag={bag} ownedBag={ownedByEncyclopediaId.get(bag.id)} />
                            <SeeOnMap
                              variant="compass"
                              name={bag.region ?? bag.name}
                              onClick={() => seeOnMap(bag.id)}
                              className="absolute right-2 bottom-2 z-10"
                            />
                          </li>
                        ))}
                      </ul>
                    </section>
                  )
                })()}

                {NON_LOCATION_SECTIONS.map((group, idx) => {
                  const bags = byType.get(group.type)
                  if (!bags || bags.length === 0) return null
                  const isFirst = idx === 0 && byState.size === 0
                  if (group.type === 'special') {
                    return (
                      <SpecialSection
                        key={group.type}
                        id={group.id}
                        label={group.label}
                        blurb={group.blurb}
                        bags={bags}
                        ownedByEncyclopediaId={ownedByEncyclopediaId}
                        first={isFirst}
                        ornament={sectionOrnament(group.ornamentFile, group.ornamentClass)}
                      />
                    )
                  }
                  return (
                    <TypeSection
                      key={group.type}
                      id={group.id}
                      label={group.label}
                      blurb={group.blurb}
                      bags={bags}
                      ownedByEncyclopediaId={ownedByEncyclopediaId}
                      first={isFirst}
                      ornament={sectionOrnament(group.ornamentFile, group.ornamentClass)}
                    />
                  )
                })}
              </div>
            )}
            </div>

            <figure className="my-16 flex flex-col items-center" aria-hidden>
              <img
                src={`${BASE}decor/${
                  view === 'dictionary' ? 'spots/animals/dog-pack-color.svg' : 'spots/people/courtship-scene-color.svg'
                }`}
                alt=""
                className="w-full max-w-lg opacity-80 select-none"
              />
              <figcaption className="font-[var(--tj-body)] italic text-sm md:text-base mt-3 text-center">
                {view === 'dictionary'
                  ? 'Bag a stray for the pack?'
                  : 'Hand and bag in marriage?'}
              </figcaption>
            </figure>

            <section>
              <div className="max-w-2xl mx-auto">
                <SectionHeader
                  id={SUGGEST_SECTION.id}
                  label={SUGGEST_SECTION.label}
                  blurb={
                    <>
                      Send a missing bag, or anything off about one that's already
                      here. Submissions land as a{' '}
                      <a
                        href="https://github.com/kayleyseow/traderparkers/issues"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2 hover:text-[var(--tj-red)] transition-colors"
                      >
                        GitHub issue
                      </a>{' '}
                      the maintainer will review.
                    </>
                  }
                  ornament={sectionOrnament(SUGGEST_SECTION.ornamentFile, SUGGEST_SECTION.ornamentClass)}
                  first
                />
              </div>
              <SuggestForm />
            </section>
          </>
        )}
      </div>
      {/* Room for the phone view switch to dock in above the footer. */}
      {toggleGone && <div aria-hidden className="md:hidden h-14" />}
      <Footer />
    </main>
  )
}

const GALLERY_GRID = 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4'

function GalleryFigure({
  file,
  caption,
  side,
  anchor,
  offset = 0,
  size = 'md',
}: {
  file: string
  caption: React.ReactNode
  side: 'left' | 'right'
  /** Element id the figure is pinned beside (e.g. a subheading), so it stays put as the page grows. */
  anchor: string
  /** Pixels below (or above, if negative) the anchor's top edge. */
  offset?: number
  size?: 'md' | 'lg' | 'xl'
}) {
  const ref = useRef<HTMLElement>(null)
  const [top, setTop] = useState<number | null>(null)
  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current
      const target = document.getElementById(anchor)
      const box = el?.offsetParent as HTMLElement | null
      if (!el || !target || !box) return
      setTop(target.getBoundingClientRect().top - box.getBoundingClientRect().top + offset)
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(document.body)
    window.addEventListener('resize', place)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [anchor, offset])
  const widthClass = size === 'xl' ? 'w-80' : size === 'lg' ? 'w-60' : 'w-44'
  const offsetClass =
    size === 'xl'
      ? side === 'left' ? '-left-80' : '-right-80'
      : size === 'lg'
      ? side === 'left' ? '-left-60' : '-right-60'
      : side === 'left' ? '-left-44' : '-right-44'
  const justifyClass = side === 'left' ? 'justify-start' : 'justify-end flex-row-reverse'
  return (
    <aside
      ref={ref}
      aria-hidden
      className={`group/figure hidden lg:block absolute ${offsetClass} ${widthClass} select-none`}
      style={{ top: top ?? 0, visibility: top === null ? 'hidden' : undefined }}
    >
      <img
        src={`${BASE}decor/${file}`}
        alt=""
        className="w-full h-auto opacity-55 group-hover/figure:opacity-100 transition-opacity duration-300"
      />
      <div className={`mt-2 flex items-center gap-1.5 ${justifyClass} opacity-0 group-hover/figure:opacity-100 transition-opacity duration-500`}>
        <span className="h-px w-0 group-hover/figure:w-4 bg-[var(--tj-ink)]/60 shrink-0 transition-[width] duration-500" />
        <span className="font-[var(--tj-body)] italic tracking-[0.06em] text-xs whitespace-nowrap opacity-80">
          {caption}
        </span>
      </div>
    </aside>
  )
}

function sectionOrnament(
  file: string | undefined,
  sizeClass = 'h-14 md:h-16',
): React.ReactNode {
  if (!file) return null
  return (
    <img
      src={`${BASE}decor/${file}`}
      alt=""
      aria-hidden
      className={`${sizeClass} w-auto select-none`}
    />
  )
}

function SpecialSection({
  id,
  label,
  blurb,
  bags,
  ownedByEncyclopediaId,
  first = false,
  ornament,
}: {
  id: string
  label: string
  blurb: string
  bags: EncyclopediaBag[]
  ownedByEncyclopediaId: Map<string, PantryBag>
  first?: boolean
  ornament?: React.ReactNode
}) {
  const grouped = useMemo(() => {
    const buckets = SPECIAL_MATERIAL_GROUPS.map((g) => ({
      group: g,
      bags: bags.filter((b) => b.materials?.[0] === g.material),
    })).filter((b) => b.bags.length > 0)
    const matchedIds = new Set(buckets.flatMap((b) => b.bags.map((x) => x.id)))
    const leftover = bags.filter((b) => !matchedIds.has(b.id))
    return { buckets, leftover }
  }, [bags])

  return (
    <section>
      <SectionHeader id={id} label={label} count={bags.length} blurb={blurb} first={first} ornament={ornament} />
      {grouped.buckets.map(({ group, bags: groupBags }, idx) => (
        <div key={group.material}>
          <MaterialSubheading id={group.id} label={group.label} count={groupBags.length} first={idx === 0} />
          <ul className={GALLERY_GRID}>
            {groupBags.map((bag) => (
              <li key={bag.id} id={`bag-${bag.id}`} className="scroll-mt-24">
                <GalleryCard bag={bag} ownedBag={ownedByEncyclopediaId.get(bag.id)} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      {grouped.leftover.length > 0 && (
        <div>
          <MaterialSubheading
            id={SPECIAL_OTHER_GROUP.id}
            label={SPECIAL_OTHER_GROUP.label}
            count={grouped.leftover.length}
            first={grouped.buckets.length === 0}
          />
          <ul className={GALLERY_GRID}>
            {grouped.leftover.map((bag) => (
              <li key={bag.id} id={`bag-${bag.id}`} className="scroll-mt-24">
                <GalleryCard bag={bag} ownedBag={ownedByEncyclopediaId.get(bag.id)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function MaterialSubheading({
  id,
  label,
  count,
  countLabel,
  first = false,
}: {
  id: string
  label: string
  count: number
  first?: boolean
  /** Optional word after the count, e.g. "states & DC". */
  countLabel?: string
}) {
  return (
    <h3
      id={id}
      className={`font-[var(--tj-body)] font-bold tracking-[0.3em] text-sm uppercase ${first ? 'mt-2' : 'mt-10'} mb-4 pb-2 border-b border-[var(--tj-ink)]/30 scroll-mt-24`}
    >
      {label}
      <span className="ml-2 font-normal opacity-50">
        · {count}
        {countLabel ? ` ${countLabel}` : ''}
      </span>
    </h3>
  )
}

function TypeSection({
  id,
  label,
  blurb,
  bags,
  ownedByEncyclopediaId,
  first = false,
  ornament,
}: {
  id: string
  label: string
  blurb: string
  bags: EncyclopediaBag[]
  ownedByEncyclopediaId: Map<string, PantryBag>
  first?: boolean
  ornament?: React.ReactNode
}) {
  return (
    <section>
      <SectionHeader id={id} label={label} count={bags.length} blurb={blurb} first={first} ornament={ornament} />
      <ul className={GALLERY_GRID}>
        {bags.map((bag) => (
          <li key={bag.id} id={`bag-${bag.id}`} className="scroll-mt-24">
            <GalleryCard bag={bag} ownedBag={ownedByEncyclopediaId.get(bag.id)} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function StatStar() {
  // Hidden on phones so the stats stack cleanly; mirrors the Footer separator.
  return (
    <span aria-hidden className="hidden md:inline opacity-30 text-base">
      ★
    </span>
  )
}

function StatNumeral({
  children,
  className = 'mr-2',
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <strong
      className={`text-4xl tracking-normal text-[var(--tj-red)] align-middle ${className}`}
      style={{ fontFamily: 'var(--tj-script)' }}
    >
      {children}
    </strong>
  )
}

function PhoneViewPill({ view, onChange, lift }: { view: EncyclopediaView; onChange: (v: EncyclopediaView) => void; lift: number }) {
  return (
    <div className="md:hidden fixed left-1/2 -translate-x-1/2 z-30 flex items-center" style={{ bottom: `calc(1rem + ${lift}px)` }}>
      <div
        role="tablist"
        aria-label="Encyclopedia view"
        className="inline-flex items-stretch border-2 border-[var(--tj-ink)] divide-x-2 divide-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)]"
      >
        {(['gallery', 'dictionary'] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => onChange(v)}
            className={`font-[var(--tj-body)] tracking-[0.22em] text-[0.6rem] uppercase font-semibold px-3 py-2 ${
              view === v ? 'bg-[var(--tj-ink)] text-[var(--tj-cream)]' : ''
            }`}
          >
            {v === 'gallery' ? 'Gallery' : 'Dictionary'}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-label="Back to top"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className="ml-2 h-[2.15rem] w-[2.15rem] inline-flex items-center justify-center border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] text-base leading-none active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
      >
        ↑
      </button>
    </div>
  )
}

function ViewToggle({
  view,
  onChange,
}: {
  view: EncyclopediaView
  onChange: (v: EncyclopediaView) => void
}) {
  // "View as" + icons + a sliding highlight, so it reads as a layout switch at a glance.
  const options = [
    { v: 'gallery' as const, label: 'Gallery', hint: 'Bag photos in a grid', icon: <GridIcon /> },
    { v: 'dictionary' as const, label: 'Dictionary', hint: 'A-to-Z list with descriptions', icon: <ListIcon /> },
  ]
  return (
    <div className="flex flex-col items-center gap-2 mb-10">
      <p className="font-[var(--tj-body)] tracking-[0.3em] text-[0.6rem] uppercase font-semibold opacity-60">View as a</p>
      <div
        role="tablist"
        aria-label="View the encyclopedia as"
        className="relative inline-grid grid-cols-2 border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)]"
      >
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-1/2 bg-[var(--tj-ink)] transition-transform duration-300 ease-[cubic-bezier(.3,1.2,.5,1)]"
          style={{ transform: view === 'dictionary' ? 'translateX(100%)' : undefined }}
        />
        {options.map(({ v, label, hint, icon }) => {
          const on = view === v
          return (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={on}
              title={hint}
              onClick={() => onChange(v)}
              className={`relative z-10 flex items-center justify-center gap-2.5 px-5 py-2.5 font-[var(--tj-body)] tracking-[0.22em] text-[0.72rem] uppercase font-semibold transition-colors duration-200 ${
                on ? 'text-[var(--tj-cream)] cursor-default' : 'text-[var(--tj-ink)] hover:bg-[var(--tj-ink)]/10 cursor-pointer'
              }`}
            >
              {icon}
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function GridIcon() {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 12 12" fill="currentColor">
      <rect x="0.5" y="0.5" width="4.5" height="4.5" />
      <rect x="7" y="0.5" width="4.5" height="4.5" />
      <rect x="0.5" y="7" width="4.5" height="4.5" />
      <rect x="7" y="7" width="4.5" height="4.5" />
    </svg>
  )
}

function ListIcon() {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 12 12" fill="currentColor">
      <rect x="0" y="1" width="12" height="1.6" />
      <rect x="0" y="5.2" width="12" height="1.6" />
      <rect x="0" y="9.4" width="8" height="1.6" />
    </svg>
  )
}

// Face-only crops of state bag photos (handles shaved off) for the gallery cards;
// built by scripts/build-face-crops.mjs. Each bag's own page keeps the full photo.
let faceCrops: Record<string, string> = {}
const faceCropsReady = fetch(`${BASE}data/face-crops.json`, { cache: 'no-cache' })
  .then((r) => (r.ok ? r.json() : {}))
  .then((m: Record<string, string>) => (faceCrops = m))
  .catch(() => faceCrops)

function useFaceCrops() {
  const [, bump] = useState(0)
  useEffect(() => {
    let live = true
    faceCropsReady.then(() => live && bump((n) => n + 1))
    return () => {
      live = false
    }
  }, [])
  return {
    src: (p: string) => photoUrl(faceCrops[p] ?? p),
    // Face crops sit inside an even border of card background so the bag reads as an object, not a swatch.
    fit: (_p: string) => 'object-contain p-3',
  }
}

function GalleryCard({
  bag,
  ownedBag,
}: {
  bag: EncyclopediaBag
  ownedBag: PantryBag | undefined
}) {
  const photos = defaultReferencePhotos(bag)
  const angles = inferAngleMap(photos)
  const front = angles.front ?? photos[0]
  const back = angles.back
  const variants = bag.variants ?? []
  const variantCount = variants.length
  const editionCount =
    variantCount === 1 ? variants[0].colorways?.length ?? 0 : variantCount

  const isSpecialPoly =
    bag.type === 'special' && (bag.materials?.includes('polypropylene') ?? false)
  const effectiveZoom = bag.cardZoom ?? (isSpecialPoly ? 1.1 : 1)
  const cardPhoto = useFaceCrops()
  // Face crops already fill the card; the zoom only exists to trim padding off full photos.
  const zoomStyle =
    effectiveZoom !== 1 && !(front && faceCrops[front]?.startsWith('bags/faces/'))
      ? { transform: `scale(${effectiveZoom})` }
      : undefined

  const photoCycle = useMemo<string[]>(() => {
    if (variantCount === 0) return []
    const hasColorways = variants.some((v) => (v.colorways?.length ?? 0) > 0)
    if (hasColorways) {
      return variants.flatMap((v) => (v.colorways ?? []).map((c) => c.photo))
    }
    if (variantCount < 2) return []
    const cycle: string[] = []
    for (const a of ANGLE_ORDER) {
      for (const v of variants) {
        const m = inferAngleMap(v.referencePhotos ?? [])
        if (m[a]) cycle.push(m[a]!)
      }
    }
    return cycle
  }, [variants, variantCount])
  const isCycling = photoCycle.length > 1
  const [cycleIndex, setCycleIndex] = useState(0)
  // Carousel frames past the first are full-size photos; only fetch them once the card is hovered.
  const [cycleLoaded, setCycleLoaded] = useState(false)
  const intervalRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current)
    },
    [],
  )

  const startCycle = () => {
    if (!isCycling || intervalRef.current !== null) return
    setCycleLoaded(true)
    intervalRef.current = window.setInterval(() => {
      setCycleIndex((i) => (i + 1) % photoCycle.length)
    }, 800)
  }

  const stopCycle = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    setCycleIndex(0)
  }

  return (
    <Link
      to={`/encyclopedia/${bag.id}`}
      onPointerEnter={startCycle}
      onPointerLeave={stopCycle}
      className="group relative border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] h-full flex flex-col scroll-mt-24 hover:-translate-y-0.5 hover:shadow-[0_4px_0_rgba(42,31,20,0.2)] transition-transform"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-[var(--tj-kraft)]/20 border-b-2 border-[var(--tj-ink)]">
        {editionCount > 1 && (
          <span
            aria-label={`${editionCount} editions`}
            className="absolute top-2 right-2 z-10 font-[var(--tj-body)] tracking-[0.2em] text-[0.55rem] uppercase font-semibold px-1.5 py-0.5 bg-[var(--tj-kraft)] border border-[var(--tj-ink)]/40 text-[var(--tj-ink)]"
          >
            {editionCount} editions
          </span>
        )}
        {front ? (
          isCycling ? (
            photoCycle.map((p, i) => (i > 0 && !cycleLoaded ? null : (
              <img
                key={p}
                src={cardPhoto.src(p)}
                alt={i === 0 ? bag.region ?? bag.name : ''}
                aria-hidden={i === 0 ? undefined : true}
                loading="lazy"
                style={zoomStyle}
                className={`absolute inset-0 w-full h-full ${cardPhoto.fit(p)} transition-opacity duration-300 ${
                  i === cycleIndex ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )))
          ) : (
            <>
              <img
                src={cardPhoto.src(front)}
                alt={bag.region ?? bag.name}
                loading="lazy"
                style={zoomStyle}
                className={`absolute inset-0 w-full h-full ${cardPhoto.fit(front)} transition-opacity duration-300 ${back ? 'group-hover:opacity-0' : ''}`}
              />
              {back && (
                <img
                  src={cardPhoto.src(back)}
                  alt=""
                  aria-hidden
                  loading="lazy"
                  style={zoomStyle}
                  className={`absolute inset-0 w-full h-full ${cardPhoto.fit(back)} opacity-0 transition-opacity duration-300 group-hover:opacity-100`}
                />
              )}
              {back && (
                <span
                  aria-hidden
                  className="absolute bottom-2 right-2 font-[var(--tj-body)] tracking-[0.2em] text-[0.55rem] uppercase font-semibold px-1.5 py-0.5 bg-[var(--tj-ink)] text-[var(--tj-cream)] opacity-0 group-hover:opacity-90 transition-opacity duration-300"
                >
                  Back
                </span>
              )}
            </>
          )
        ) : (
          <div className="w-full h-full flex items-center justify-center text-center px-3">
            <span
              className="text-[var(--tj-ink)]/40 text-3xl leading-tight"
              style={{ fontFamily: 'var(--tj-script)' }}
            >
              {bag.region ?? bag.name}
            </span>
          </div>
        )}
      </div>
      <div className="p-3 flex-1 flex flex-col">
        <h3 className="font-[var(--tj-body)] text-base font-bold leading-tight">
          {bag.region ?? bag.name}
        </h3>
        {bag.region && (
          <p className="font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold opacity-60 mt-0.5">
            {bag.state}
          </p>
        )}
        {ownedBag && (
          <p
            className="font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase font-semibold mt-auto pt-2 text-[var(--tj-red)]/80"
            aria-label="Also in Parker's pantry"
          >
            ★ Parker’s
          </p>
        )}
      </div>
    </Link>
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
        <filter id="paperCrumpleEncyclopedia" x="0" y="0" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.015"
            numOctaves="3"
            seed="11"
          />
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
      <rect width="100%" height="100%" filter="url(#paperCrumpleEncyclopedia)" />
    </svg>
  )
}
