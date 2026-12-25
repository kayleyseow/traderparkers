import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { EncyclopediaBag, PantryBag, Store } from './types'
import { parseLocalDate } from './dates'
import { defaultReferencePhotos, photoUrl } from './bagPhotos'

const BASE = import.meta.env.BASE_URL
const CARD_WIDTH = 260
// Northeast inset: the crop of the main map it magnifies, and where the
// magnified copy sits to the right of Maine.
const NE_CROP = { x: 798, y: 151, w: 138, h: 141 }
const NE_BOX = { x: 985, y: 18, w: 330 }
const NE_SCALE = NE_BOX.w / NE_CROP.w
const NE_BOX_H = NE_CROP.h * NE_SCALE
const VIEW_W = NE_BOX.x + NE_BOX.w + 8
// Vintage compass-star engraving in the open water below the inset.
const COMPASS = { x: 1038, y: 418, size: 224 }
// North is straight up on the map.
const COMPASS_NORTH_DEG = 0
// Room below the compass for its S label.
const VIEW_H = Math.max(610, NE_BOX.y + NE_BOX_H + 8, COMPASS.y + COMPASS.size + 30)
const FULL_VIEW: View = { x: 0, y: 0, w: VIEW_W, h: VIEW_H }
const MAX_ZOOM = 4
const SMALL_SCREEN = '(max-width: 767px)'
const TAP_SLOP_PX = 6

function clampView(v: View): View {
  const w = Math.min(VIEW_W, Math.max(VIEW_W / MAX_ZOOM, v.w))
  const h = (w * VIEW_H) / VIEW_W
  return { w, h, x: Math.min(VIEW_W - w, Math.max(0, v.x)), y: Math.min(VIEW_H - h, Math.max(0, v.y)) }
}

function starPath(cx: number, cy: number, r: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rad = i % 2 === 0 ? r : r * 0.45
    return `${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`
  })
  return `M${pts.join('L')}Z`
}

type MapRegion = { id: string; state: string; name: string; d: string; centroid: [number, number] }
type MapData = { width: number; height: number; nation: string; regions: MapRegion[] }
type Status = 'owned' | 'partial' | 'available' | 'none'
type RegionBag = { entry: EncyclopediaBag; owned?: PantryBag }
type Active = { id: string; x: number; y: number; pinned: boolean; kbd?: boolean }
type View = { x: number; y: number; w: number; h: number }

const FILL: Record<Status, string> = {
  owned: 'fill-[var(--tj-red)] hover:fill-[var(--tj-red-dark)]',
  partial: 'fill-[url(#us-map-partial)] hover:fill-[url(#us-map-partial-hover)]',
  available: 'fill-[url(#us-map-stripes)] hover:fill-[url(#us-map-stripes-hover)]',
  none: '',
}
const FILL_INSET: Record<Status, string> = {
  owned: FILL.owned,
  partial: 'fill-[url(#us-map-partial-inset)] hover:fill-[url(#us-map-partial-hover-inset)]',
  available: 'fill-[url(#us-map-stripes-inset)] hover:fill-[url(#us-map-stripes-hover-inset)]',
  none: '',
}

// Load animation: no-bag states fill first, then not-yet, then bagged, each
// wave sweeping west to east.
const WAVE: Record<Status, number> = { none: 0, available: 1, partial: 2, owned: 2 }
const WAVE_GAP_MS = 900
const SWEEP_MS = 700
const FADE_MS = 450
const STICKER_SWEEP_MS = 1400
// Store pins pop in one by one, earliest store first, once the states have filled in.
const FILL_DONE_MS = 2 * WAVE_GAP_MS + SWEEP_MS + FADE_MS
const PIN_IN_STEP_MS = 140
const PIN_IN_MS = 420
const PIN_OUT_STEP_MS = 70
const PIN_OUT_MS = 240

function formatMonth(iso: string) {
  return parseLocalDate(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

export default function UsMap({
  bags,
  encyclopediaById,
  stores,
  stickers = false,
  catalog = false,
  title = 'Treasure Map',
  moreLink,
  wide = false,
  allStores = false,
  cityRings = false,
  stickerToggle = false,
  onPickBag,
  flash,
  sectionId,
  bordered = true,
  banner = false,
  hideTitle = false,
}: {
  bags: PantryBag[]
  encyclopediaById: Map<string, EncyclopediaBag>
  stores: Map<string, Store>
  /** Bag cutouts stuck on each bagged state. Off on the Pantry; kept for the Encyclopedia map. */
  stickers?: boolean
  /** Encyclopedia heat map: shade by number of designs instead of Parker's progress; no store pins. */
  catalog?: boolean
  title?: string
  /** Optional link under the legend, e.g. to the standalone map page. */
  moreLink?: { to: string; label: string }
  /** Fill the whole page width (standalone map page). */
  wide?: boolean
  /** Offer an overlay dotting every Trader Joe's store (catalog map page). */
  allStores?: boolean
  /** Ring the city each city bag is named for (catalog map page). */
  cityRings?: boolean
  /** Offer a legend checkbox that sticks each state's bag on the map. */
  stickerToggle?: boolean
  /** Footnote mode: clicking a state or its sticker jumps to that bag elsewhere on the page; no hover cards. */
  onPickBag?: (entryId: string) => void
  /** Light up a bag's sticker(s) and its state; bump `n` to replay for the same bag. */
  flash?: { id: string; n: number }
  /** Anchor id for the map section (e.g. for the Encyclopedia's side index). */
  sectionId?: string
  /** Heavy rule under the map; off when the map sits inside a larger section. */
  bordered?: boolean
  /** Letter the title onto an engraved ribbon banner instead of plain text. */
  banner?: boolean
  /** Keep the title for screen readers only (the full-screen map page). */
  hideTitle?: boolean
}) {
  const navigate = useNavigate()
  useEffect(() => {
    if (!flash) return
    const root = wrapRef.current
    if (!root) return
    const els = [...root.querySelectorAll(`[data-bag="${flash.id}"]`)]
    els.forEach((el) => {
      el.classList.remove('us-map-flash')
      void (el as SVGElement).getBoundingClientRect()
      el.classList.add('us-map-flash')
    })
    const t = window.setTimeout(() => els.forEach((el) => el.classList.remove('us-map-flash')), 3800)
    return () => window.clearTimeout(t)
      }, [flash?.n])
  const [map, setMap] = useState<MapData | null>(null)
  const [active, setActive] = useState<Active | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [reduceMotion] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  // A map that already played its intro this page visit (e.g. remounted by a
  // Gallery <-> Dictionary switch) shows up finished; the compass can still replay it.
  const introKey = sectionId ?? title
  const [introDone] = useState(() => PLAYED_INTROS.has(introKey))
  const [started, setStarted] = useState(reduceMotion || introDone)
  const [view, setView] = useState<View>(FULL_VIEW)
  const svgRef = useRef<SVGSVGElement>(null)
  const viewRef = useRef(view)
  viewRef.current = view
  const lastFocusRef = useRef<Element | null>(null)
  const gestureRef = useRef<{
    pointers: Map<number, { x: number; y: number }>
    startView: View
    startDist: number
    anchor: { x: number; y: number }
    origin: { x: number; y: number }
    moved: boolean
  }>({ pointers: new Map(), startView: FULL_VIEW, startDist: 0, anchor: { x: 0, y: 0 }, origin: { x: 0, y: 0 }, moved: false })
  const zoom = VIEW_W / view.w

  // Pins at the stores where Parker bought each bag.
  const [storePoints, setStorePoints] = useState<Record<string, [number, number]> | null>(null)
  const [showPins, setShowPins] = useState(true)
  const [showAllStores, setShowAllStores] = useState(false)
  const [showStickers, setShowStickers] = useState(false)
  // Footnote mode's light hover label: just the bag's name (and year).
  const [tip, setTip] = useState<{ x: number; y: number; name: string; sub?: string } | null>(null)
  const stickersOn = stickers || showStickers
  // hidden → in (pop in, earliest first) → shown; unchecking runs out (latest first) → hidden.
  const [pinPhase, setPinPhase] = useState<'hidden' | 'in' | 'out'>('hidden')
  const [pinRun, setPinRun] = useState(0)
  const [compassSpin, setCompassSpin] = useState(0)
  const [fanned, setFanned] = useState<{ key: string; via: 'hover' | 'tap' } | null>(null)
  // A tapped-open fan folds back up when you tap anywhere outside it.
  useEffect(() => {
    if (!fanned || fanned.via !== 'tap') return
    const onDown = (e: PointerEvent) => {
      const inFan = (e.target as Element | null)?.closest?.(`[data-fan="${fanned.key}"]`)
      if (!inFan) setFanned(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [fanned])
  useEffect(() => {
    fetch(`${BASE}data/store-points.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setStorePoints)
      .catch(() => setStorePoints(null))
  }, [])

  // Zoom and pan are for phone-sized screens only; on larger screens the map
  // stays fixed at full size.
  const [canZoom, setCanZoom] = useState(() => window.matchMedia?.(SMALL_SCREEN).matches ?? false)
  useEffect(() => {
    const mq = window.matchMedia?.(SMALL_SCREEN)
    if (!mq) return
    const onChange = () => {
      setCanZoom(mq.matches)
      if (!mq.matches) setView(FULL_VIEW)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    fetch(`${BASE}data/us-map.json`)
      .then((r) => (r.ok ? (r.json() as Promise<MapData>) : null))
      .then(setMap)
      .catch(() => setMap(null))
  }, [])

  const bagsByRegion = useMemo(() => {
    const ownedById = new Map<string, PantryBag>()
    for (const b of bags) if (b.encyclopediaId && !ownedById.has(b.encyclopediaId)) ownedById.set(b.encyclopediaId, b)
    const byRegion = new Map<string, RegionBag[]>()
    for (const entry of encyclopediaById.values()) {
      if (entry.type !== 'state' || !entry.stateCode) continue
      const region = entry.stateCode
      const list = byRegion.get(region) ?? []
      list.push({ entry, owned: ownedById.get(entry.id) })
      byRegion.set(region, list)
    }
    return byRegion
  }, [bags, encyclopediaById])

  // The state whose bag was asked for glows yellow on top of the map for a moment.
  const flashRegion = flash
    ? map?.regions.find((r) => bagsByRegion.get(r.id)?.some((b) => b.entry.id === flash.id))
    : undefined

  // Catalog mode counts bags; color variants of the same bag count once.
  const designCount = (id: string) => bagsByRegion.get(id)?.length ?? 0
  const maxDesigns = Math.max(0, ...[...bagsByRegion.values()].map((l) => l.length))
  const regionLabel = (id: string) => (catalog ? catalogLabel(designCount(id)) : labelFor(statusOf(id)))

  const statusOf = (id: string): Status => {
    const list = bagsByRegion.get(id)
    if (!list?.length) return 'none'
    const owned = list.filter((b) => b.owned).length
    return owned === 0 ? 'available' : owned === list.length ? 'owned' : 'partial'
  }


  useEffect(() => {
    if (!map || started || !wrapRef.current) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setStarted(true)
          io.disconnect()
        }
      },
      // Play once most of the map is on screen, i.e. after scrolling down to it.
      { threshold: 0.6 },
    )
    io.observe(wrapRef.current)
    return () => io.disconnect()
  }, [map, started])

  // Stickers sweep west to east; on the catalog map they start once the colors are in.
  useEffect(() => {
    if (started) PLAYED_INTROS.add(introKey)
  }, [started, introKey])
  const skipIntro = introDone && compassSpin === 0

  const stickerIn = (region: MapRegion): React.CSSProperties | undefined => {
    if (skipIntro) return undefined
    if (!catalog) return fillIn(region)
    if (reduceMotion) return undefined
    if (!started) return { opacity: 0 }
    const delay = FADE_MS + (region.centroid[0] / (map?.width ?? 975)) * STICKER_SWEEP_MS
    return { animation: `us-map-in ${FADE_MS}ms ease-out ${Math.round(delay)}ms both` }
  }

  const fillIn = (region: MapRegion): React.CSSProperties | undefined => {
    if (skipIntro) return undefined
    if (reduceMotion) return undefined
    if (!started) return { opacity: 0 }
    // Catalog map: every state's color appears at once; the stickers sweep in after.
    if (catalog) return { animation: `us-map-in ${FADE_MS}ms ease-out both` }
    const delay = WAVE[statusOf(region.id)] * WAVE_GAP_MS + (region.centroid[0] / (map?.width ?? 975)) * SWEEP_MS
    return { animation: `us-map-in ${FADE_MS}ms ease-out ${Math.round(delay)}ms both` }
  }

  useEffect(() => {
    if (!active?.pinned) return
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setActive(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setActive(null)
      ;(lastFocusRef.current as HTMLElement | SVGElement | null)?.focus?.()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [active?.pinned])

  const pointFor = (e: { clientX: number; clientY: number }) => {
    const rect = wrapRef.current!.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const pointForRegion = (region: MapRegion) => {
    const rect = wrapRef.current!.getBoundingClientRect()
    const k = rect.width / view.w
    return { x: (region.centroid[0] - view.x) * k, y: (region.centroid[1] - view.y) * k }
  }

  // Keep a keyboard-focused state on screen while zoomed in.
  const revealRegion = (region: MapRegion) => {
    const [cx, cy] = region.centroid
    const v = viewRef.current
    if (cx >= v.x && cx <= v.x + v.w && cy >= v.y && cy <= v.y + v.h) return
    setView(clampView({ ...v, x: cx - v.w / 2, y: cy - v.h / 2 }))
  }

  // The bag a state's click/sticker points to: its current design, else the first.
  const pickFor = (id: string) => {
    const list = bagsByRegion.get(id)
    return (list?.find((b) => !b.entry.retired) ?? list?.[0])?.entry
  }
  const pick = (id: string) => {
    const entry = pickFor(id)
    if (entry && onPickBag) onPickBag(entry.id)
  }

  const regionProps = (region: MapRegion, inset = false) =>
    onPickBag
      ? {
          role: inset ? undefined : 'link',
          tabIndex: inset ? -1 : 0,
          'aria-label': inset ? undefined : `${region.name}: ${regionLabel(region.id)}. Jump to its bags.`,
          onClick: () => {
            setTip(null)
            pick(region.id)
          },
          onPointerMove: (e: React.PointerEvent) => {
            if (e.pointerType !== 'mouse') return
            setTip({ ...pointFor(e), name: region.name, sub: regionLabel(region.id) })
          },
          onPointerLeave: () => setTip(null),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            pick(region.id)
          },
        }
      : {
    role: inset ? undefined : 'button',
    tabIndex: inset ? -1 : 0,
    'aria-label': inset ? undefined : `${region.name}: ${regionLabel(region.id)}`,
    'aria-expanded': inset ? undefined : Boolean(active?.pinned && active.id === region.id),
    onFocus: (e: React.FocusEvent<SVGElement>) => {
      if (inset || active?.pinned || !e.currentTarget.matches(':focus-visible')) return
      revealRegion(region)
      requestAnimationFrame(() => setActive({ id: region.id, ...pointForRegion(region), pinned: false, kbd: true }))
    },
    onBlur: () => {
      if (!inset && !active?.pinned) setActive((a) => (a?.id === region.id && a.kbd ? null : a))
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType !== 'mouse' || active?.pinned) return
      setActive({ id: region.id, ...pointFor(e), pinned: false })
    },
    onPointerLeave: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && !active?.pinned) setActive(null)
    },
    onClick: (e: React.MouseEvent) => {
      const same = active?.pinned && active.id === region.id
      setActive(same ? null : { id: region.id, ...pointFor(e), pinned: true })
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      lastFocusRef.current = e.currentTarget
      setActive({ id: region.id, ...pointForRegion(region), pinned: true, kbd: true })
    },
        }

  const clientToSvg = (clientX: number, clientY: number, v: View) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const fx = (clientX - rect.left) / rect.width
    const fy = (clientY - rect.top) / rect.height
    return { x: v.x + fx * v.w, y: v.y + fy * v.h, fx, fy }
  }

  const zoomBy = (factor: number, center?: { x: number; y: number }) => {
    setActive(null)
    setView((v) => {
      const c = center ?? { x: v.x + v.w / 2, y: v.y + v.h / 2 }
      const w = v.w / factor
      const k = w / v.w
      return clampView({ x: c.x - (c.x - v.x) * k, y: c.y - (c.y - v.y) * k, w, h: (w * VIEW_H) / VIEW_W })
    })
  }

  // Touch: two fingers pinch-zoom (and pan), one finger pans once zoomed in.
  // A drag past TAP_SLOP_PX swallows the click so panning never opens a card.
  const beginGesture = () => {
    const g = gestureRef.current
    const pts = [...g.pointers.values()]
    g.startView = viewRef.current
    if (pts.length >= 2) {
      const [a, b] = pts
      g.startDist = Math.hypot(a.x - b.x, a.y - b.y) || 1
      g.anchor = clientToSvg((a.x + b.x) / 2, (a.y + b.y) / 2, g.startView)
    } else if (pts.length === 1) {
      g.origin = pts[0]
    }
  }

  // Fingers pinch and drag; a mouse or pen drags a zoomed-in map with its main button.
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canZoom) return
    if (e.pointerType !== 'touch' && (e.button !== 0 || zoom <= 1.01)) return
    const g = gestureRef.current
    if (g.pointers.size === 0) g.moved = false
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    beginGesture()
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = gestureRef.current
    if (!g.pointers.has(e.pointerId)) return
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = [...g.pointers.values()]
    const rect = svgRef.current!.getBoundingClientRect()
    if (pts.length >= 2) {
      const [a, b] = pts
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const w = g.startView.w / (dist / g.startDist)
      const fx = ((a.x + b.x) / 2 - rect.left) / rect.width
      const fy = ((a.y + b.y) / 2 - rect.top) / rect.height
      const h = (w * VIEW_H) / VIEW_W
      g.moved = true
      setActive(null)
      setView(clampView({ x: g.anchor.x - fx * w, y: g.anchor.y - fy * h, w, h }))
    } else if (pts.length === 1 && VIEW_W / g.startView.w > 1.01) {
      const dx = pts[0].x - g.origin.x
      const dy = pts[0].y - g.origin.y
      if (!g.moved && Math.hypot(dx, dy) < TAP_SLOP_PX) return
      // Keep the drag going if the pointer leaves the map; held only once it's a drag, so a plain click still reaches its state.
      if (!g.moved && e.pointerType !== 'touch') svgRef.current?.setPointerCapture(e.pointerId)
      g.moved = true
      const k = g.startView.w / rect.width
      setView(clampView({ ...g.startView, x: g.startView.x - dx * k, y: g.startView.y - dy * k }))
    }
  }

  const onPointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = gestureRef.current
    if (!g.pointers.delete(e.pointerId)) return
    beginGesture()
  }

  const onClickCapture = (e: React.MouseEvent) => {
    if (!gestureRef.current.moved) return
    gestureRef.current.moved = false
    e.stopPropagation()
    e.preventDefault()
  }

  // Trackpad pinch (ctrl+wheel) zooms the map instead of the page; iOS
  // gesture events are canceled so a pinch on the map doesn't zoom Safari.
  useEffect(() => {
    const el = svgRef.current
    if (!el || !canZoom) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      const p = clientToSvg(e.clientX, e.clientY, viewRef.current)
      zoomBy(Math.exp(-e.deltaY / 100), p)
    }
    const stop = (e: Event) => e.preventDefault()
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', stop)
    el.addEventListener('gesturechange', stop)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', stop)
      el.removeEventListener('gesturechange', stop)
    }
  }, [map, canZoom])

  const storeVisits = useMemo(() => {
    const byStore = new Map<string, RegionBag[]>()
    const ordered = [...bags].filter((b) => b.encyclopediaId).sort((a, b) => a.dateAcquired.localeCompare(b.dateAcquired))
    for (const b of ordered) {
      const entry = encyclopediaById.get(b.encyclopediaId!)
      if (!entry) continue
      const list = byStore.get(b.storeNumber) ?? []
      list.push({ entry, owned: b })
      byStore.set(b.storeNumber, list)
    }
    return { byStore }
  }, [bags, encyclopediaById])

  const storeRegion = (n: string): MapRegion => {
    const st = stores.get(n)
    const pt = storePoints?.[n] ?? [0, 0]
    return { id: `store:${n}`, state: st?.state ?? '', name: st ? `${st.city}, ${st.state} #${n}` : `Store #${n}`, d: '', centroid: pt }
  }

  const activeRegion =
    active &&
    (active.id.startsWith('store:') ? storeRegion(active.id.slice(6)) : map?.regions.find((r) => r.id === active.id))
  const dc = map?.regions.find((r) => r.id === 'DC')

  const bboxes = useMemo(() => {
    const out = new Map<string, { w: number; h: number }>()
    for (const r of map?.regions ?? []) {
      const n = r.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []
      const xs = n.filter((_, i) => i % 2 === 0)
      const ys = n.filter((_, i) => i % 2 === 1)
      out.set(r.id, { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) })
    }
    return out
  }, [map])

  // Pins too close to tell apart (e.g. two DC stores a mile apart) stack into one
  // pin that fans out into a small arc on hover, tap, or Enter.
  const clusterStores = (k: number) => {
    const groups: { key: string; stores: string[]; x: number; y: number }[] = []
    for (const n of storeVisits.byStore.keys()) {
      const p = storePoints?.[n]
      if (!p) continue
      const g = groups.find((g) => Math.hypot(g.x - p[0], g.y - p[1]) < 9 * k)
      if (g) {
        g.stores.push(n)
        g.x = g.stores.reduce((a, m) => a + storePoints![m][0], 0) / g.stores.length
        g.y = g.stores.reduce((a, m) => a + storePoints![m][1], 0) / g.stores.length
      } else groups.push({ key: n, stores: [n], x: p[0], y: p[1] })
    }
    for (const g of groups) g.key = [...g.stores].sort().join('+')
    return groups
  }

  const pinBody = (k: number, isActive: boolean, bagCount: number) => {
    const h = 15 * k
    const r = 5.2 * k
    return (
      <>
        <path
          d={`M0 0 L${-r * 0.82} ${-h + r * 0.55} A${r} ${r} 0 1 1 ${r * 0.82} ${-h + r * 0.55} Z`}
          className={`transition-[fill] duration-150 ${isActive ? 'fill-[var(--tj-red)]' : 'fill-[#fbf5e6] group-hover/pin:fill-[var(--tj-red)] group-focus-visible/pin:fill-[var(--tj-red)]'}`}
          stroke="var(--tj-ink)"
          strokeWidth={(isActive ? 2 : 1.2) * k}
          strokeLinejoin="round"
        />
        <circle
          cx={0}
          cy={-h + r * 0.15}
          r={2.1 * k}
          className={`transition-[fill] duration-150 ${isActive ? 'fill-[#fbf5e6]' : 'fill-[var(--tj-red)] group-hover/pin:fill-[#fbf5e6] group-focus-visible/pin:fill-[#fbf5e6]'}`}
        />
        {bagCount > 1 && (
          <g transform={`translate(${r * 1.05} ${-h - r * 0.55})`}>
            <circle r={4.3 * k} fill="var(--tj-ink)" />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fill="#fbf5e6"
              style={{ fontSize: 6.2 * k, fontWeight: 700, fontFamily: 'var(--tj-body)' }}
            >
              {bagCount}
            </text>
          </g>
        )}
      </>
    )
  }

  const storePin = (n: string, x: number, y: number, k: number, inset: boolean, clusterKey?: string) => {
    const list = storeVisits.byStore.get(n) ?? []
    const id = `store:${n}`
    return (
      <g
        key={`pin-${n}`}
        transform={`translate(${x} ${y})`}
        data-pin={inset ? undefined : id}
        role={inset ? undefined : 'button'}
        tabIndex={inset ? -1 : 0}
        aria-hidden={inset ? true : undefined}
        aria-label={inset ? undefined : `${storeRegion(n).name}: ${list.length} ${list.length === 1 ? 'bag' : 'bags'}`}
        className="group/pin cursor-pointer outline-none"
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' || active?.pinned) return
          e.stopPropagation()
          setActive({ id, ...pointFor(e), pinned: false })
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse' && !active?.pinned) setActive(null)
        }}
        onClick={(e) => {
          e.stopPropagation()
          const same = active?.pinned && active.id === id
          setActive(same ? null : { id, ...pointFor(e), pinned: true })
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && clusterKey) {
            e.stopPropagation()
            setActive(null)
            setFanned(null)
            requestAnimationFrame(() => document.querySelector<SVGElement>(`[data-cluster="${clusterKey}"]`)?.focus())
            return
          }
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          setActive({ id, ...pointForRegion(storeRegion(n)), pinned: true, kbd: true })
        }}
      >
        <g key={`pop-${pinRun}`} style={clusterKey ? undefined : pinAnim([n])}>
          {pinBody(k, active?.id === id, list.length)}
        </g>
      </g>
    )
  }

  const storeOrder = useMemo(() => new Map([...storeVisits.byStore.keys()].map((n, i) => [n, i])), [storeVisits])

  // Launch: start the pins once the state fill-in animation has finished.
  useEffect(() => {
    if (!started || !storePoints || pinPhase !== 'hidden' || !showPins) return
    const t = setTimeout(() => setPinPhase('in'), reduceMotion ? 0 : FILL_DONE_MS)
    return () => clearTimeout(t)
    // Only the first launch; toggles drive the phase afterwards.
      }, [started, storePoints])

  const togglePins = (on: boolean) => {
    setShowPins(on)
    setFanned(null)
    setActive((a) => (a?.id.startsWith('store:') ? null : a))
    setPinRun((r) => r + 1)
    if (on) setPinPhase('in')
    else if (reduceMotion) setPinPhase('hidden')
    else setPinPhase('out')
  }

  useEffect(() => {
    if (pinPhase !== 'out') return
    const total = (storeOrder.size - 1) * PIN_OUT_STEP_MS + PIN_OUT_MS
    const t = setTimeout(() => setPinPhase('hidden'), total)
    return () => clearTimeout(t)
  }, [pinPhase, pinRun, storeOrder])

  const pinAnim = (stores: string[]): React.CSSProperties | undefined => {
    if (reduceMotion) return undefined
    const order = Math.min(...stores.map((n) => storeOrder.get(n) ?? 0))
    const base = { transformOrigin: '0px 0px' }
    if (pinPhase === 'in')
      return { ...base, animation: `us-map-pin-in ${PIN_IN_MS}ms cubic-bezier(.34,1.56,.64,1) ${order * PIN_IN_STEP_MS}ms both` }
    if (pinPhase === 'out')
      return { ...base, animation: `us-map-pin-out ${PIN_OUT_MS}ms ease-in ${(storeOrder.size - 1 - order) * PIN_OUT_STEP_MS}ms both` }
    return undefined
  }

  const renderPins = (scale: number) => {
    if (catalog || !storePoints || pinPhase === 'hidden') return null
    const inset = scale !== 1
    // Bigger pins on phones so they're tappable; they keep their on-screen size while zooming.
    const k = (canZoom ? 3 : 1.5) / (scale * zoom)
    return (
      <g>
        {clusterStores(k).map((g) => {
          if (g.stores.length === 1) {
            const [x, y] = storePoints[g.stores[0]]
            return storePin(g.stores[0], x, y, k, inset)
          }
          const layerKey = `${inset ? 'inset' : 'main'}:${g.key}`
          const open = fanned?.key === layerKey
          const names = g.stores.map((n) => `#${n}`).join(', ')
          const city = stores.get(g.stores[0])
          if (!open) {
            return (
              <g
                key={`cluster-${g.key}`}
                transform={`translate(${g.x} ${g.y})`}
                data-cluster={inset ? undefined : g.key}
                role={inset ? undefined : 'button'}
                tabIndex={inset ? -1 : 0}
                aria-hidden={inset ? true : undefined}
                aria-expanded={inset ? undefined : false}
                aria-label={
                  inset ? undefined : `${g.stores.length} stores near ${city ? `${city.city}, ${city.state}` : 'here'} (${names}). Press Enter to show them.`
                }
                className="group/pin cursor-pointer outline-none"
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setFanned({ key: layerKey, via: 'hover' })
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  setActive(null)
                  setFanned({ key: layerKey, via: 'tap' })
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  setFanned({ key: layerKey, via: 'tap' })
                  requestAnimationFrame(() =>
                    document.querySelector<SVGElement>(`[data-pin="store:${g.stores[0]}"]`)?.focus(),
                  )
                }}
              >
                <g key={`pop-${pinRun}`} style={pinAnim(g.stores)}>
                  {g.stores.slice(0, 3).map((_, i, arr) => (
                    <g key={i} transform={`translate(${(i - (arr.length - 1) / 2) * 3.2 * k} ${-i * 0.6 * k})`}>
                      {pinBody(k, false, i === arr.length - 1 ? g.stores.reduce((a, n) => a + (storeVisits.byStore.get(n)?.length ?? 0), 0) : 0)}
                    </g>
                  ))}
                </g>
              </g>
            )
          }
          const R = (12 + 5 * g.stores.length) * k
          const spots = g.stores.map((n, i) => {
            const a = Math.PI + (Math.PI * (i + 1)) / (g.stores.length + 1)
            return { n, x: g.x + R * Math.cos(a), y: g.y + R * Math.sin(a) * 0.9 }
          })
          return (
            <g
              key={`fan-${g.key}`}
              data-fan={layerKey}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse' && fanned?.via === 'hover') {
                  setFanned(null)
                  if (!active?.pinned) setActive(null)
                }
              }}
            >
              <circle cx={g.x} cy={g.y - R * 0.45} r={R + 14 * k} fill="transparent" />
              {spots.map((sp) => (
                <line
                  key={`lead-${sp.n}`}
                  x1={g.x}
                  y1={g.y}
                  x2={sp.x}
                  y2={sp.y}
                  stroke="var(--tj-ink)"
                  strokeOpacity={0.6}
                  strokeWidth={0.9 * k}
                  className="pointer-events-none"
                />
              ))}
              <circle cx={g.x} cy={g.y} r={1.8 * k} fill="var(--tj-ink)" className="pointer-events-none" />
              {spots.map((sp) => storePin(sp.n, sp.x, sp.y, k, inset, g.key))}
            </g>
          )
        })}
      </g>
    )
  }

  // Open water (and other non-land space) on the main map, for moving overlapping
  // stickers out to with a leader line, like the small Northeast states.
  const isOpen = useMemo(() => {
    if (!map) return null
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx) return null
    const land = new Path2D(map.nation)
    return (x: number, y: number) =>
      x > 4 &&
      x < map.width - 4 &&
      y > 4 &&
      y < map.height - 4 &&
      !(x > NE_CROP.x - 6 && x < NE_CROP.x + NE_CROP.w + 6 && y > NE_CROP.y - 6 && y < NE_CROP.y + NE_CROP.h + 6) &&
      !ctx.isPointInPath(land, x, y)
  }, [map])

  // Open water inside the Northeast inset (in main-map units), kept clear of the frame.
  const isOpenInset = useMemo(() => {
    if (!map) return null
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx) return null
    const land = new Path2D(map.nation)
    const m = 3
    return (x: number, y: number) =>
      x > NE_CROP.x + m &&
      x < NE_CROP.x + NE_CROP.w - m &&
      y > NE_CROP.y + m &&
      y < NE_CROP.y + NE_CROP.h - m &&
      !ctx.isPointInPath(land, x, y)
  }, [map])

  // Big stickers keep their spot; any sticker that would overlap one already placed
  // moves to the nearest open water that fits it, joined back by a dashed leader.
  type Placed = { size: number; cx: number; cy: number; spot: boolean; owned: { entry: EncyclopediaBag } }
  const calloutCache = CALLOUT_CACHE
  const calloutOverlaps = (items: Placed[], inset = false) => {
    const open = inset ? isOpenInset : isOpen
    if (!open) return
    const area = inset
      ? { x0: NE_CROP.x, y0: NE_CROP.y, x1: NE_CROP.x + NE_CROP.w, y1: NE_CROP.y + NE_CROP.h, step: 2 }
      : { x0: 0, y0: 0, x1: map?.width ?? 975, y1: map?.height ?? 610, step: 6 }
    const key = (inset ? 'inset|' : '') + items.map((i) => `${i.cx},${i.cy},${i.size},${i.spot}`).join('|')
    const cached = calloutCache.get(key)
    if (cached) {
      items.forEach((p, i) => ([p.cx, p.cy, p.spot] = cached[i]))
      return
    }
    // Slight touching is fine (the bag photos have soft margins); real overlaps are not.
    const GAP = inset ? 1 : 2
    // Bounding box of the (about 4:5) bag photo after its little tilt.
    const rect = (p: Placed) => {
      const t = (Math.abs((hash(p.owned.entry.id) % 21) - 10) * Math.PI) / 180
      const w = p.size * 0.8
      const h = p.size
      return { w: w * Math.cos(t) + h * Math.sin(t) + GAP, h: w * Math.sin(t) + h * Math.cos(t) + GAP }
    }
    const hits = (a: Placed, b: Placed) => {
      const ra = rect(a)
      const rb = rect(b)
      return Math.abs(a.cx - b.cx) * 2 < ra.w + rb.w && Math.abs(a.cy - b.cy) * 2 < ra.h + rb.h
    }
    const fitsWater = (x: number, y: number, size: number) => {
      const hw = (size * 0.8) / 2
      const hh = size / 2
      for (const fx of [-1, 0, 1]) for (const fy of [-1, 0, 1]) if (!open(x + fx * hw, y + fy * hh)) return false
      return true
    }
    const done: Placed[] = []
    const order = [...items].sort((a, b) => Number(b.spot) - Number(a.spot) || b.size - a.size)
    const free = (q: Placed) => !done.some((d) => hits(q, d))
    for (const p of order) {
      if (p.spot || free(p)) {
        done.push(p)
        continue
      }
      // First try nudging it (and then a slightly smaller sticker) while staying over land.
      let moved = false
      for (const scale of [1]) {
        for (const r of [0.15, 0.3, 0.45, 0.6]) {
          for (let a = 0; a < 8 && !moved; a++) {
            const x = p.cx + Math.cos((a * Math.PI) / 4) * r * p.size
            const y = p.cy + Math.sin((a * Math.PI) / 4) * r * p.size
            const q = { ...p, cx: x, cy: y, size: p.size * scale }
            const inBox = !inset || (x > area.x0 + q.size * 0.45 && x < area.x1 - q.size * 0.45 && y > area.y0 + q.size * 0.55 && y < area.y1 - q.size * 0.55)
            if (inBox && !open(x, y) && free(q)) {
              Object.assign(p, { cx: x, cy: y, size: q.size })
              moved = true
            }
          }
          if (moved) break
        }
        if (moved) break
      }
      if (moved) {
        done.push(p)
        continue
      }
      let best: [number, number] | null = null
      let bestD = Infinity
      for (let y = area.y0 + area.step; y < area.y1; y += area.step) {
        for (let x = area.x0 + area.step; x < area.x1; x += area.step) {
          const d = (x - p.cx) ** 2 + (y - p.cy) ** 2
          if (d >= bestD) continue
          if (!fitsWater(x, y, p.size)) continue
          if (done.some((q) => hits({ ...p, cx: x, cy: y }, q))) continue
          best = [x, y]
          bestD = d
        }
      }
      if (best) {
        p.cx = best[0]
        p.cy = best[1]
        p.spot = true
      }
      done.push(p)
    }
    calloutCache.set(key, items.map((p) => [p.cx, p.cy, p.spot]))
  }

  // A cutout of each bagged state's bag on the map.
  // Small states inside the Northeast crop get their sticker in the inset only.
  const renderStickers = (scale: number) => {
    if (!stickersOn || !map) return null
    const inset = scale !== 1
    const placed = map.regions.flatMap((region) => {
      const list = bagsByRegion.get(region.id)
      // Catalog map: the state's current bag (retired designs only if nothing newer).
      const owned = catalog ? (list?.find((b) => !b.entry.retired) ?? list?.[0]) : list?.find((b) => b.owned)
      const box = bboxes.get(region.id)
      if (!owned || !box) return []
      const [rx, ry] = region.centroid
      // Catalog map: stickers find their own room (see calloutOverlaps), so no fixed spots.
      const spot = inset || catalog ? undefined : STICKER_SPOTS[region.id]
      if (!spot) {
        const inCrop =
          rx > NE_CROP.x && rx < NE_CROP.x + NE_CROP.w && ry > NE_CROP.y && ry < NE_CROP.y + NE_CROP.h
        const small = Math.max(box.w, box.h) < 90
        if (inset !== (inCrop && small) && !(catalog && !inset)) return []
      }
      const size = spot
        ? SPOT_SIZE
        : inset
          ? catalog
            ? CATALOG_INSET_STICKER
            : Math.min(30, Math.max(11, Math.min(box.w, box.h) * 1.05))
          : catalog
            ? CATALOG_STICKER
            : Math.min(76, Math.max(27, Math.min(box.w, box.h) * 1))
      // Catalog map: a state with several bags gets one sticker per bag, each at its own spot.
      if (catalog && !inset && !spot && list && list.length > 1 && list.every((b) => MULTI_SPOTS[b.entry.id])) {
        return list.map((b) => {
          const [cx, cy] = MULTI_SPOTS[b.entry.id]
          return { region, owned: b, size, cx, cy, ax: cx, ay: cy, spot: false }
        })
      }
      const [cx, cy] = spot ?? region.centroid
      const [ax, ay] = region.centroid
      return [{ region, owned, size, cx, cy, ax, ay, spot: Boolean(spot) }]
    })
    if (catalog) calloutOverlaps(placed, inset)
    return (
      <>
        <g className="pointer-events-none" stroke="var(--tj-ink)" strokeWidth={0.7 / scale} strokeDasharray={`${2 / scale} ${1.5 / scale}`} fill="var(--tj-ink)">
          {placed
            .filter((p) => p.spot)
            .map(({ region, owned, cx, cy, ax, ay }) => (
              <g key={`leader-${region.id}-${owned.entry.id}`} style={stickerIn(region)}>
                <line x1={ax} y1={ay} x2={cx} y2={cy} />
                <circle cx={ax} cy={ay} r={1.3 / scale} stroke="none" />
              </g>
            ))}
        </g>
      <g className="pointer-events-none" filter={`url(#${inset ? 'us-map-sticker-inset' : 'us-map-sticker'})`}>
        {placed.map(({ region, owned, size, cx, cy }) => {
          const tilt = (hash(owned.entry.id) % 21) - 10
          return (
            <g key={`sticker-${region.id}-${owned.entry.id}`} style={stickerIn(region)}>
              <g
                data-bag={owned.entry.id}
                {...(onPickBag
                  ? {
                      role: inset ? undefined : 'button',
                      tabIndex: inset ? -1 : 0,
                      'aria-label': inset ? undefined : `${owned.entry.name} bag. Jump to it.`,
                      'aria-hidden': inset ? true : undefined,
                      onClick: (e: React.MouseEvent) => {
                        e.stopPropagation()
                        setTip(null)
                        onPickBag(owned.entry.id)
                      },
                      onPointerMove: (e: React.PointerEvent) => {
                        if (e.pointerType !== 'mouse') return
                        setTip({ ...pointFor(e), name: owned.entry.name, sub: bagSub(owned.entry) })
                      },
                      onPointerLeave: () => setTip(null),
                      onFocus: (e: React.FocusEvent<SVGGElement>) => {
                        const r = e.currentTarget.getBoundingClientRect()
                        const w = wrapRef.current!.getBoundingClientRect()
                        setTip({ x: r.left + r.width / 2 - w.left, y: r.top - w.top, name: owned.entry.name, sub: bagSub(owned.entry) })
                      },
                      onBlur: () => setTip(null),
                      onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return
                        e.preventDefault()
                        const el = e.currentTarget
                        el.classList.add('is-pressed')
                        window.setTimeout(() => el.classList.remove('is-pressed'), 140)
                        onPickBag(owned.entry.id)
                      },
                      className:
                        'us-map-sticker-btn cursor-pointer outline-none',
                      style: { pointerEvents: 'auto', transformBox: 'fill-box', transformOrigin: 'center' } as React.CSSProperties,
                    }
                  : {})}
              >
              <image
                href={`${BASE}bags/thumbs/${owned.entry.id}.webp`}
                x={cx - size / 2}
                y={cy - size / 2}
                width={size}
                height={size}
                preserveAspectRatio="xMidYMid meet"
                transform={`rotate(${tilt} ${cx} ${cy})`}
              />

              </g>
            </g>
          )
        })}
      </g>
      </>
    )
  }

  // A double ring on each city a city bag is named for; dashed when retired.
  const renderCityRings = (scale: number) => {
    if (!cityRings) return null
    const inset = scale !== 1
    const r = 6.5 / scale / zoom
    return (
      <g>
        {Object.entries(CITY_POINTS).map(([id, [x, y]]) => {
          const entry = encyclopediaById.get(id)
          if (!entry) return null
          const dash = entry.retired ? `${2.2 / scale / zoom} ${1.6 / scale / zoom}` : undefined
          const label = `${entry.name} city bag${entry.retired ? ' (retired)' : ''}${entry.year ? `, ${entry.year}` : ''}`
          return (
            <g
              key={`city-${id}`}
              role={inset ? undefined : 'link'}
              tabIndex={inset ? -1 : 0}
              aria-label={inset ? undefined : `${label}. Open its encyclopedia page.`}
              aria-hidden={inset ? true : undefined}
              className="cursor-pointer outline-none group/city"
              onClick={(e) => {
                e.stopPropagation()
                navigate(`/encyclopedia/${id}`)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  navigate(`/encyclopedia/${id}`)
                }
              }}
              style={started || reduceMotion ? undefined : { opacity: 0 }}
            >
              <title>{label}</title>
              <circle cx={x} cy={y} r={r} fill="rgba(251,245,230,0.18)" stroke="var(--tj-ink)" strokeWidth={3 / scale / zoom} strokeDasharray={dash} />
              <circle
                cx={x}
                cy={y}
                r={r}
                fill="none"
                stroke="#fbf5e6"
                strokeWidth={1.4 / scale / zoom}
                strokeDasharray={dash}
                className="group-hover/city:stroke-[var(--tj-red)] group-focus-visible/city:stroke-[var(--tj-red)]"
              />
            </g>
          )
        })}
      </g>
    )
  }

  // Every Trader Joe's store as a small dot; hover one for its name.
  const renderAllStores = (scale: number) => {
    if (!allStores || !showAllStores || !storePoints) return null
    const r = (canZoom ? 2.2 : 1.7) / scale / zoom
    return (
      <g aria-hidden className="us-map-stores-in">
        {Object.entries(storePoints).map(([n, [x, y]]) => {
          const st = stores.get(n)
          return (
            <circle key={`all-${n}`} cx={x} cy={y} r={r} fill="#fbf5e6" stroke="var(--tj-ink)" strokeWidth={0.45 / scale / zoom}>
              {st && <title>{`${st.name} #${n} · ${st.city}, ${st.state}`}</title>}
            </circle>
          )
        })}
      </g>
    )
  }

  // Clicking the compass blanks the map and plays the fill-in (then the pins) again.
  const replayMap = () => {
    setCompassSpin((n) => n + 1)
    if (reduceMotion) return
    setActive(null)
    setFanned(null)
    setPinPhase('hidden')
    setStarted(false)
    setTimeout(() => setStarted(true), 400)
  }

  const noBagStyle = (id: string) =>
    catalog ? { fill: heatFill(designCount(id)) } : statusOf(id) === 'none' ? { fill: NOBAG.fill } : null

  // One copy of the map; scale > 1 is the Northeast inset, whose strokes and
  // stripe patterns are shrunk so they render at the same visual weight.
  const renderLayer = (scale: number) => {
    if (!map) return null
    const inset = scale !== 1
    const fills = inset ? FILL_INSET : FILL
    const clipId = inset ? 'us-map-active-clip-inset' : 'us-map-active-clip'
    return (
      <g>
        <g className="pointer-events-none" fill="none" stroke="var(--tj-ink)" strokeOpacity={0.55} strokeLinejoin="round">
          {map.regions.map((region) => (
            <path key={`base-${region.id}`} d={region.d} strokeWidth={0.8 / scale / zoom} />
          ))}
        </g>
        {map.regions.map((region) => {
          const status = statusOf(region.id)
          // States with no bag at all are decoration only: no hover, click or tab stop.
          const interactive = status !== 'none'
          return (
            <path
              key={region.id}
              d={region.d}
              {...(interactive ? regionProps(region, inset || region.id === 'DC') : { 'aria-hidden': true })}
              className={`${fills[status]} ${interactive ? 'cursor-pointer' : 'pointer-events-none'} ${catalog && interactive ? 'hover:brightness-75' : ''} outline-none transition-[fill,filter] duration-150`}
              stroke={NOBAG.outline}
              strokeWidth={NOBAG.outlineWidth / scale / zoom}
              strokeOpacity={NOBAG.outlineOpacity}
              strokeLinejoin="round"
              style={{ ...fillIn(region), ...noBagStyle(region.id) }}
            />
          )
        })}
        <path d={map.nation} fill="none" className="stroke-[var(--tj-ink)] pointer-events-none" strokeWidth={1.2 / scale / zoom} strokeLinejoin="round" />
        {flashRegion && flash && (
          <path
            key={`flash-${flash.n}`}
            d={flashRegion.id === 'DC' && dc ? starPath(dc.centroid[0], dc.centroid[1], inset ? 6 : 4) : flashRegion.d}
            className="us-map-flash-region pointer-events-none"
            fill="rgb(243, 205, 96)"
            stroke="var(--tj-ink)"
            strokeWidth={2 / scale / zoom}
            strokeLinejoin="round"
          />
        )}
        {activeRegion && activeRegion.d && activeRegion.id !== 'DC' && (
          <>
            <clipPath id={clipId}>
              <path d={activeRegion.d} />
            </clipPath>
            <path
              d={activeRegion.d}
              fill="none"
              clipPath={`url(#${clipId})`}
              className="pointer-events-none"
              stroke={NOBAG.outline}
              strokeWidth={4 / scale / zoom}
              strokeLinejoin="round"
            />
          </>
        )}
        {dc && inset && (
          <path
            d={starPath(dc.centroid[0], dc.centroid[1], 6)}
            strokeLinejoin="round"
            {...regionProps(dc, true)}
            className={`${fills[statusOf('DC')]} cursor-pointer ${catalog ? 'hover:brightness-75' : ''} outline-none`}
            stroke={NOBAG.outline}
            strokeWidth={(active?.id === 'DC' ? 2 : 1) / scale}
            style={{ ...fillIn(dc), ...noBagStyle('DC') }}
          />
        )}
        {dc && !inset && (
          <circle
            cx={dc.centroid[0]}
            cy={dc.centroid[1]}
            r={2.6}
            {...regionProps(dc)}
            className={`${fills[statusOf('DC')]} cursor-pointer ${catalog ? 'hover:brightness-75' : ''} outline-none`}
            stroke={NOBAG.outline}
            strokeWidth={(active?.id === 'DC' ? 2 : 1) / scale}
            style={{ ...fillIn(dc), ...noBagStyle('DC') }}
          />
        )}
        {renderStickers(scale)}
        {renderPins(scale)}
        {renderAllStores(scale)}
        {renderCityRings(scale)}
      </g>
    )
  }

  return (
    <section
      id={sectionId}
      aria-labelledby="us-map-heading"
      className={`mx-auto w-full ${wide ? 'max-w-none' : 'max-w-6xl'} px-2 sm:px-4 ${bordered ? 'mb-16 border-b-2 border-[var(--tj-ink)] pb-8' : 'pb-2'}`}
    >
      {hideTitle ? (
        <h2 id="us-map-heading" className="sr-only">
          {title}
        </h2>
      ) : banner ? (
        <h2 id="us-map-heading" className="relative z-10 -mb-5 w-full">
          <span className="sr-only">{title}</span>
          {/* Ribbon + lettering baked into one SVG (built by scripts/build-banner.cjs). */}
          <img
            src={`${BASE}decor/ribbons/banner-coast-to-coast.svg`}
            alt=""
            aria-hidden
            className="mx-auto block h-auto w-full max-w-[50.4rem]"
          />
        </h2>
      ) : (
      <h2
          id="us-map-heading"
          className="text-center text-[var(--tj-red)] text-3xl md:text-4xl leading-none mb-5"
          style={{ fontFamily: 'var(--tj-script)' }}
        >
          {title}
        </h2>
      )}

      <div ref={wrapRef} className="relative">
        {map ? (
          <svg
            ref={svgRef}
            viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
            className="w-full h-auto block select-none"
            role="group"
            aria-label={
              catalog
                ? "Map of US states by number of Trader Joe's bags. Tab through the states; press Enter to see a state's bags."
                : "Map of US states by bag status. Tab through the states; press Enter to see a state's bags."
            }
            // Unzoomed, pins near the edge (Seattle's on phones) may poke past it instead of being cut off.
            style={
              canZoom
                ? { touchAction: zoom > 1.01 ? 'none' : 'pan-y', cursor: zoom > 1.01 ? 'grab' : undefined, overflow: zoom > 1.01 ? 'hidden' : 'visible' }
                : { overflow: 'visible' }
            }
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onClickCapture={onClickCapture}
          >
            <defs>
              {[
                ['us-map-sticker', 1],
                ['us-map-sticker-inset', NE_SCALE],
              ].map(([id, k]) => (
                <filter key={id as string} id={id as string} x="-30%" y="-30%" width="160%" height="160%">
                  <feMorphology in="SourceAlpha" operator="dilate" radius={1.6 / (k as number)} result="grow" />
                  <feFlood floodColor="#fbf5e6" result="paper" />
                  <feComposite in="paper" in2="grow" operator="in" result="border" />
                  <feMerge result="sticker">
                    <feMergeNode in="border" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                  <feDropShadow dx={0.8 / (k as number)} dy={1.2 / (k as number)} stdDeviation={0.8 / (k as number)} floodColor="#2a1f14" floodOpacity={0.45} />
                </filter>
              ))}
              {[1, NE_SCALE].map((k) => {
                const sfx = k === 1 ? '' : '-inset'
                const size = 6 / k
                return (
                  <g key={sfx}>
                    <AvailablePattern id={`us-map-stripes${sfx}`} k={k} bg="var(--tj-cream-dark)" strength={1} />
                    <AvailablePattern id={`us-map-stripes-hover${sfx}`} k={k} bg="var(--tj-kraft)" strength={1.4} />
                    <StripePattern id={`us-map-partial${sfx}`} size={size} bg={PARTIAL.fill} stripe={PARTIAL.fill} opacity={0} />
                    <StripePattern id={`us-map-partial-hover${sfx}`} size={size} bg={PARTIAL.hover} stripe={PARTIAL.hover} opacity={0} />
                  </g>
                )
              })}
            </defs>
            {renderLayer(1)}

            <rect
              x={NE_CROP.x}
              y={NE_CROP.y}
              width={NE_CROP.w}
              height={NE_CROP.h}
              fill="none"
              stroke="var(--tj-ink)"
              strokeWidth={0.8}
              strokeDasharray="3 2"
              className="pointer-events-none"
            />
            <g stroke="var(--tj-ink)" strokeWidth={0.6} strokeDasharray="3 2" opacity={0.6} className="pointer-events-none">
              <line x1={NE_CROP.x + NE_CROP.w} y1={NE_CROP.y} x2={NE_BOX.x} y2={NE_BOX.y} />
              <line x1={NE_CROP.x + NE_CROP.w} y1={NE_CROP.y + NE_CROP.h} x2={NE_BOX.x} y2={NE_BOX.y + NE_BOX_H} />
            </g>
            <rect x={NE_BOX.x + 3} y={NE_BOX.y + 3} width={NE_BOX.w} height={NE_BOX_H} fill="var(--tj-ink)" className="pointer-events-none" />
            <rect x={NE_BOX.x} y={NE_BOX.y} width={NE_BOX.w} height={NE_BOX_H} fill="var(--tj-cream)" stroke="var(--tj-ink)" strokeWidth={1.5} />
            <text
              aria-hidden
              x={NE_BOX.x + NE_BOX.w / 2}
              y={NE_BOX.y - 8}
              textAnchor="middle"
              className="fill-[var(--tj-ink)] font-[var(--tj-body)] uppercase"
              style={{ fontSize: 10, letterSpacing: '0.3em', fontWeight: 600, opacity: 0.7 }}
            >
              Northeast
            </text>
            <svg
              x={NE_BOX.x}
              y={NE_BOX.y}
              width={NE_BOX.w}
              height={NE_BOX_H}
              viewBox={`${NE_CROP.x} ${NE_CROP.y} ${NE_CROP.w} ${NE_CROP.h}`}
              overflow="hidden"
              aria-hidden
            >
              {renderLayer(NE_SCALE)}
            </svg>
            <g
              role="button"
              tabIndex={0}
              aria-label="Replay the map animation"
              className="group/compass cursor-pointer outline-none"
              transform={`rotate(${COMPASS_NORTH_DEG} ${COMPASS.x + COMPASS.size / 2} ${COMPASS.y + COMPASS.size / 2})`}
              onClick={(e) => {
                e.stopPropagation()
                replayMap()
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                replayMap()
              }}
            >
              <title>Replay the map</title>
              <circle
                cx={COMPASS.x + COMPASS.size / 2}
                cy={COMPASS.y + COMPASS.size / 2}
                r={COMPASS.size / 2}
                fill="transparent"
              />
              {/* Button press: dips in and springs back on each click (or Enter/Space). */}
              <g
                key={`press-${compassSpin}`}
                style={
                  compassSpin && !reduceMotion
                    ? { transformBox: 'fill-box', transformOrigin: 'center', animation: 'us-map-press 220ms ease-out' }
                    : undefined
                }
              >
                <image
                  href={`${BASE}decor/icons/compass-star.png`}
                  x={COMPASS.x}
                  y={COMPASS.y}
                  width={COMPASS.size}
                  height={COMPASS.size}
                  className="transition-opacity duration-150 group-hover/compass:opacity-75 group-focus-visible/compass:opacity-75"
                />
              </g>
              <text
                x={COMPASS.x + COMPASS.size / 2}
                y={COMPASS.y - 4}
                textAnchor="middle"
                fill="var(--tj-red)"
                style={{ fontFamily: 'var(--tj-script)', fontSize: 26 }}
              >
                N
              </text>
              <text
                x={COMPASS.x + COMPASS.size / 2}
                y={COMPASS.y + COMPASS.size + 24}
                textAnchor="middle"
                fill="var(--tj-red)"
                style={{ fontFamily: 'var(--tj-script)', fontSize: 26 }}
              >
                S
              </text>
            </g>
          </svg>
        ) : (
          <div style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }} aria-hidden />
        )}

        <p className="sr-only" aria-live="polite">
          {activeRegion && !activeRegion.id.startsWith('store:') && (active?.pinned || active?.kbd)
            ? describeRegion(activeRegion, bagsByRegion.get(activeRegion.id) ?? [], statusOf(activeRegion.id), catalog)
            : ''}
        </p>

        {tip && onPickBag && (
          <div
            aria-hidden
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full whitespace-nowrap border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[2px_2px_0_var(--tj-ink)] px-2.5 py-1 text-center"
            style={{ left: tip.x, top: tip.y - 12 }}
          >
            <span className="block text-[var(--tj-red)] text-lg leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
              {tip.name}
            </span>
            {tip.sub && (
              <span className="block mt-0.5 font-[var(--tj-body)] tracking-[0.18em] text-[0.55rem] uppercase opacity-60">{tip.sub}</span>
            )}
          </div>
        )}

        {activeRegion && wrapRef.current && !onPickBag && (
          <RegionCard
            focusFirst={Boolean(active?.pinned && active.kbd)}
            region={activeRegion}
            list={
              activeRegion.id.startsWith('store:')
                ? storeVisits.byStore.get(activeRegion.id.slice(6)) ?? []
                : bagsByRegion.get(activeRegion.id) ?? []
            }
            stores={stores}
            x={active!.x}
            y={active!.y}
            containerLeft={wrapRef.current.getBoundingClientRect().left}
            containerHeight={wrapRef.current.clientHeight}
            pinned={active!.pinned}
            catalog={catalog}
          />
        )}
      </div>

      {map && canZoom && (
          <div className="mt-4 flex items-center justify-center gap-2" role="group" aria-label="Map zoom">
            {[
              { label: 'Zoom out', text: '−', onClick: () => zoomBy(1 / 1.6), disabled: zoom <= 1.01 },
              { label: 'Zoom in', text: '+', onClick: () => zoomBy(1.6), disabled: zoom >= MAX_ZOOM - 0.01 },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                aria-label={b.label}
                onClick={b.onClick}
                disabled={b.disabled}
                className="h-9 w-9 border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] text-[var(--tj-ink)] text-xl leading-none font-semibold shadow-[2px_2px_0_var(--tj-ink)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)] disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]"
              >
                {b.text}
              </button>
            ))}
            {zoom > 1.01 && (
              <button
                type="button"
                onClick={() => {
                  setActive(null)
                  setView(FULL_VIEW)
                }}
                className="h-9 px-3 border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] text-[var(--tj-ink)] font-[var(--tj-body)] font-semibold tracking-[0.15em] text-[0.6rem] uppercase shadow-[2px_2px_0_var(--tj-ink)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]"
              >
                Reset
              </button>
            )}
          </div>
        )}

      {catalog ? (
        <ul className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 font-[var(--tj-body)] tracking-[0.2em] text-[0.6rem] uppercase font-semibold">
          <LegendItem swatch="" swatchStyle={{ background: heatFill(1) }} label="1 bag" />
          <LegendItem swatch="" swatchStyle={{ background: heatFill(2) }} label="2 bags" />
          {maxDesigns > 2 && <LegendItem swatch="" swatchStyle={{ background: heatFill(3) }} label="3+ bags" />}
          <LegendItem swatch="" swatchStyle={{ background: heatFill(0) }} label="No bag yet" />
          {cityRings && (
            <>
              <li className="flex items-center gap-2">
                <svg aria-hidden width={14} height={14} viewBox="0 0 14 14" className="block">
                  <circle cx={7} cy={7} r={5} fill="none" stroke="var(--tj-ink)" strokeWidth={2.6} />
                  <circle cx={7} cy={7} r={5} fill="none" stroke="#fbf5e6" strokeWidth={1.1} />
                </svg>
                <span className="opacity-90">City bag</span>
              </li>
              <li className="flex items-center gap-2">
                <svg aria-hidden width={14} height={14} viewBox="0 0 14 14" className="block">
                  <circle cx={7} cy={7} r={5} fill="none" stroke="var(--tj-ink)" strokeWidth={2.2} strokeDasharray="2.4 1.8" />
                </svg>
                <span className="opacity-90">Retired city bag</span>
              </li>
            </>
          )}
          {stickerToggle && (
            <li>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showStickers}
                  onChange={(e) => setShowStickers(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className="inline-flex h-3 w-3 items-center justify-center border border-[var(--tj-ink)] bg-[var(--tj-cream)] peer-checked:bg-[var(--tj-red)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--tj-red)]"
                >
                  {showStickers && (
                    <svg viewBox="0 0 10 10" width={9} height={9}>
                      <path d="M1.6 5.2 L4 7.6 L8.4 2.4" fill="none" stroke="#fbf5e6" strokeWidth={1.6} strokeLinecap="square" strokeLinejoin="miter" />
                    </svg>
                  )}
                </span>
                <span className="opacity-90">Bag stickers</span>
              </label>
            </li>
          )}
          {allStores && storePoints && (
            <li>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showAllStores}
                  onChange={(e) => setShowAllStores(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className="inline-flex h-3 w-3 items-center justify-center border border-[var(--tj-ink)] bg-[var(--tj-cream)] peer-checked:bg-[var(--tj-red)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--tj-red)]"
                >
                  {showAllStores && (
                    <svg viewBox="0 0 10 10" width={9} height={9}>
                      <path d="M1.6 5.2 L4 7.6 L8.4 2.4" fill="none" stroke="#fbf5e6" strokeWidth={1.6} strokeLinecap="square" strokeLinejoin="miter" />
                    </svg>
                  )}
                </span>
                <span className="flex items-center gap-1.5">
                  <svg aria-hidden width={8} height={8} viewBox="0 0 8 8" className="block">
                    <circle cx={4} cy={4} r={3} fill="#fbf5e6" stroke="var(--tj-ink)" strokeWidth={1} />
                  </svg>
                  <span className="opacity-90">All {Object.keys(storePoints).length} stores</span>
                </span>
              </label>
            </li>
          )}
        </ul>
      ) : (
      <ul className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 font-[var(--tj-body)] tracking-[0.2em] text-[0.6rem] uppercase font-semibold">
        <LegendItem swatch="bg-[var(--tj-red)]" label="Bagged" />
        <LegendItem swatch="" swatchStyle={{ background: PARTIAL.fill }} label="Partly bagged" />
        <li className="flex items-center gap-2">
          <svg aria-hidden width={14} height={10} className="block border border-[var(--tj-ink)] box-content">
            <defs>
              <pattern id="us-map-legend-hatch" patternUnits="userSpaceOnUse" width={4} height={4} patternTransform="rotate(45)">
                <rect width={4} height={4} fill="var(--tj-cream-dark)" />
                <line x1={0} y1={0} x2={0} y2={4} stroke="var(--tj-ink)" strokeWidth={0.8} strokeOpacity={0.55} />
                <line x1={0} y1={0} x2={4} y2={0} stroke="var(--tj-ink)" strokeWidth={0.8} strokeOpacity={0.55} />
              </pattern>
            </defs>
            <rect width={14} height={10} fill="url(#us-map-legend-hatch)" />
          </svg>
          <span className="opacity-90">Still out there</span>
        </li>
        <LegendItem swatch="" swatchStyle={{ background: NOBAG.fill }} label="No bag (yet)" />
        {storePoints && (
          <li>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showPins}
                onChange={(e) => togglePins(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className="inline-flex h-3 w-3 items-center justify-center border border-[var(--tj-ink)] bg-[var(--tj-cream)] peer-checked:bg-[var(--tj-red)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--tj-red)]"
              >
                {showPins && (
                  <svg viewBox="0 0 10 10" width={9} height={9}>
                    <path d="M1.6 5.2 L4 7.6 L8.4 2.4" fill="none" stroke="#fbf5e6" strokeWidth={1.6} strokeLinecap="square" strokeLinejoin="miter" />
                  </svg>
                )}
              </span>
              <span className="flex items-center gap-1">
                <svg aria-hidden width={9} height={13} viewBox="-5.6 -19.8 11.2 20.6" className="block">
                  <path d="M0 0 L-4.3 -12.1 A5.2 5.2 0 1 1 4.3 -12.1 Z" fill="#fbf5e6" stroke="var(--tj-ink)" strokeWidth={1.2} strokeLinejoin="round" />
                  <circle cx={0} cy={-14.2} r={2.1} fill="var(--tj-red)" />
                </svg>
                <span className="opacity-90">Stores</span>
              </span>
            </label>
          </li>
        )}
      </ul>
      )}
      {moreLink && (
        <p className="mt-4 text-center">
          <Link
            to={moreLink.to}
            className="font-[var(--tj-body)] tracking-[0.25em] text-[0.6rem] uppercase font-semibold underline underline-offset-4 opacity-70 hover:opacity-100 hover:text-[var(--tj-red)]"
          >
            {moreLink.label}
          </Link>
        </p>
      )}
      {canZoom && (
        <p className="mt-3 text-center font-[var(--tj-body)] italic text-sm opacity-70">
          Pinch or use + / − to zoom, drag to move around, tap a state for its bags.
        </p>
      )}
    </section>
  )
}

// Encyclopedia heat map: no bag is blacked out; more designs, deeper TJ red.
function heatFill(count: number) {
  return ['#2a1f14', '#cc5f55', '#9a151b', '#6b0c10'][Math.min(count, 3)]
}

function bagSub(entry: EncyclopediaBag) {
  return [entry.year, entry.retired && 'Retired'].filter(Boolean).join(' · ') || undefined
}

function catalogLabel(count: number) {
  return count === 0 ? 'no bag yet' : `${count} bag${count === 1 ? '' : 's'}`
}

function labelFor(status: Status) {
  return { owned: 'bagged', partial: 'partly bagged', available: 'still out there', none: 'no bag yet' }[status]
}

function LegendItem({ swatch, swatchStyle, label }: { swatch: string; swatchStyle?: React.CSSProperties; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden style={swatchStyle} className={`inline-block h-3 w-4 border border-[var(--tj-ink)] ${swatch}`} />
      <span className="opacity-90">{label}</span>
    </li>
  )
}

function RegionCard({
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
}: {
  catalog?: boolean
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
      <p className="text-[var(--tj-red)] text-2xl leading-none mb-2" style={{ fontFamily: 'var(--tj-script)' }}>
        {region.name}
      </p>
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

function StripePattern({
  id,
  bg,
  stripe,
  opacity,
  size = 6,
  angle = 45,
}: {
  id: string
  bg: string
  stripe: string
  opacity: number
  size?: number
  angle?: number
}) {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={size} height={size} patternTransform={`rotate(${angle})`}>
      <rect width={size} height={size} style={{ fill: bg }} />
      <line x1={0} y1={0} x2={0} y2={size} style={{ stroke: stripe }} strokeWidth={(1.4 * size) / 6} strokeOpacity={opacity} />
    </pattern>
  )
}

// Sticker layouts are the same every time the map mounts (e.g. switching Gallery <-> Dictionary),
// so the open-water search runs once per page load, not once per map instance.
const CALLOUT_CACHE = new Map<string, [number, number, boolean][]>()
// Maps (by section id/title) whose intro animation already played during this page visit.
const PLAYED_INTROS = new Set<string>()

// Sticker spots for states with more than one bag (catalog map), same projection as below.
const MULTI_SPOTS: Record<string, [number, number]> = {
  'ca-norcal': [70, 222],
  'ca-socal': [92, 384],
  'nv': [128, 212],
  'nv-poker-chips': [156, 296],
  'az': [208, 344],
  'az-sonoran-voyage': [212, 430],
  'ga': [756, 462],
  'ga-atlanta': [720, 414],
  'tn': [706, 350],
  'tn-nashville': [650, 356],
}

// City bags' cities on the 975x610 Albers USA canvas (same projection as
// scripts/build-store-points.mjs: geoAlbersUsa().scale(1300).translate([487.5, 305])).
export const CITY_POINTS: Record<string, [number, number]> = {
  'or-portland': [79.5, 90.1],
  'il-chicago': [638.2, 226.1],
  'pa-philadelphia': [854.2, 237.1],
  'ma-boston': [908.7, 167.1],
  'tn-nashville': [665.1, 355.1],
  'ga-atlanta': [715, 405.1],
}

// No bag (yet): warm faded gray with the same thin ink outline as every state.
const NOBAG = { fill: '#8c8574', outline: 'var(--tj-ink)', outlineWidth: 0.8, outlineOpacity: 0.85 }

// Main-map sticker spots for states too small to hold one: pulled offshore (or
// over a bagless neighbor) with a dashed leader back to the state.
const SPOT_SIZE = 37
// Every sticker on the catalog map's main view is the same size.
const CATALOG_STICKER = 60
// Inset stickers are drawn in main-map units and magnified by NE_SCALE, so this lands near CATALOG_STICKER on screen.
const CATALOG_INSET_STICKER = 24
const STICKER_SPOTS: Record<string, [number, number]> = {
  NH: [928, 96],
  MA: [958, 166],
  RI: [960, 203],
  CT: [936, 236],
  NJ: [902, 262],
  DE: [912, 298],
  MD: [902, 334],
  DC: [908, 372],
}


function hash(str: string) {
  let h = 0
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

function describeRegion(region: MapRegion, list: RegionBag[], status: Status, catalog = false) {
  if (!list.length) return `${region.name}: no Trader Joe's bag yet.`
  if (catalog) {
    const bags = list.map(({ entry }) => [entry.name, entry.year, entry.retired && 'retired'].filter(Boolean).join(', '))
    return `${region.name}: ${bags.join('; ')}.`
  }
  const bags = list.map(({ entry, owned }) => `${entry.name}, ${owned ? `collected ${formatMonth(owned.dateAcquired)}` : 'not yet'}`)
  return `${region.name}: ${labelFor(status)}. ${bags.join('; ')}.`
}

// Partly bagged: TJ red faded 60% into the cream paper.
const PARTIAL = { fill: '#c26d61', hover: '#a85549' }

// Still out there: an engraved crosshatch, like the Fearless Flyer's line art.
// Sizes are in map units at 1x; k shrinks them for the zoomed Northeast inset.
function AvailablePattern({ id, k, bg, strength }: { id: string; k: number; bg: string; strength: number }) {
  const ink = 'var(--tj-ink)'
  const o = (n: number) => Math.min(1, n * strength)
  const u = (n: number) => n / k
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={u(10)} height={u(10)} patternTransform="rotate(45)">
      <rect width={u(10)} height={u(10)} style={{ fill: bg }} />
      <line x1={0} y1={0} x2={0} y2={u(10)} style={{ stroke: ink }} strokeWidth={u(1)} strokeOpacity={o(0.3)} />
      <line x1={0} y1={0} x2={u(10)} y2={0} style={{ stroke: ink }} strokeWidth={u(1)} strokeOpacity={o(0.3)} />
    </pattern>
  )
}
