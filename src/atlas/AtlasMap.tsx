import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { NE_CROP, NOBAG, starPath, type MapRegion, type View } from '../map/geometry'
import { ATLAS_H as VIEW_H, ATLAS_W as VIEW_W, JUMPS, type Jump, LENS, LENS_CLOSED, LENS_SCALE, fromLens } from './canvas'
import { RegionCard } from '../map/RegionCard'
import { toMap } from '../map/projection'
import { StoreCard } from './StoreCard'
import Sea, { SEA_TINT, SEA_TINT_D } from './Sea'
import Locator from './Locator'
import { GraticuleLabels, GraticuleLines } from './Graticule'
import { ATLAS_MAX_ZOOM, useZoom } from './useZoom'
import type { AtlasApi, AtlasData, AtlasOverlay, AtlasTool, AtlasView, DrawContext } from './types'


// The open card: a state's, or a store's (`id` is then its store number). Only one at a time.
// A store card is tied to the store's spot on the map (mx, my) and placed beside it on every
// render, so it stays next to its pin however the map moves; a state card stays where it opened.
type Active = { id: string; x: number; y: number; pinned: boolean; kbd?: boolean; kind?: 'store'; mx?: number; my?: number }

/**
 * The /map atlas: every state shaded by the current view, overlays drawn on
 * top (on the main map and again inside the Northeast close-up), with zoom
 * and pan on every screen size. `children` render over the map's corner
 * (the Map Key).
 */
export default function AtlasMap({
  data,
  view,
  overlays,
  initialView,
  onViewChange,
  controlsTarget,
  fullscreen,
  tool,
  onHover,
  apiRef,
  lensOpen = false,
  onLens,
  hideLocator = false,
  guide,
  children,
}: {
  data: AtlasData
  view: AtlasView
  overlays: AtlasOverlay[]
  /** Starting zoom/position, e.g. from the page link. */
  initialView?: View
  /** Called after the user zooms or pans (debounced). */
  onViewChange?: (v: View) => void
  /** Where to put the zoom buttons (e.g. beside the map); under the map if not given. */
  controlsTarget?: HTMLElement | null
  /** Offer a full-screen button (the page owns what goes full screen). */
  fullscreen?: { on: boolean; toggle: () => void }
  /** The active tool, which takes over clicks on the map. */
  tool?: AtlasTool | null
  /** The map-unit spot under the pointer (null when it leaves the map). */
  onHover?: (pt: { x: number; y: number } | null) => void
  /** Filled with controls the page can call (fly to a spot, show the whole map). */
  apiRef?: React.MutableRefObject<AtlasApi | null>
  /** Whether the Northeast close-up is up. */
  lensOpen?: boolean
  onLens?: (open: boolean) => void
  /** Hide the corner locator (the road trip's bottom band covers that corner). */
  hideLocator?: boolean
  /** Drawn over the layers on the main map while a guided trip plays (e.g. its moving marker). */
  guide?: AtlasOverlay['Draw'] | null
  children?: ReactNode
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const z = useZoom(svgRef, true)
  const { zoom } = z
  const [active, setActive] = useState<Active | null>(null)
  const [reduceMotion] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  // The close-up mounts closed (shrunk onto its crop) and rises on the next
  // frame; closing sinks it back, then it unmounts.
  const [lensMounted, setLensMounted] = useState(lensOpen)
  const [lensUp, setLensUp] = useState(lensOpen)
  useEffect(() => {
    if (lensOpen) {
      setLensMounted(true)
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setLensUp(true)))
      return () => cancelAnimationFrame(r)
    }
    setLensUp(false)
    if (reduceMotion) setLensMounted(false)
  }, [lensOpen, reduceMotion])
  const lastFocusRef = useRef<Element | null>(null)
  const openTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(openTimer.current), [])
  // Screen pixels per map unit at zoom 1, so labels can keep a steady size on screen.
  const [unitPx, setUnitPx] = useState(1)
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const measure = () => {
      const w = el.getBoundingClientRect().width
      if (w > 0) setUnitPx(w / VIEW_W)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const layerIds = useMemo(() => new Set(overlays.map((o) => o.id)), [overlays.map((o) => o.id).join(',')])
  // A ring on a spot the page asked to point out (e.g. a search result); fades after a few seconds.
  const [ping, setPing] = useState<{ x: number; y: number; n: number } | null>(null)
  useEffect(() => {
    if (!ping) return
    const t = window.setTimeout(() => setPing(null), 4500)
    return () => window.clearTimeout(t)
  }, [ping])
  if (apiRef)
    apiRef.current = {
      flyTo: z.flyTo,
      flyToBox: z.flyToBox,
      flyHome: z.flyHome,
      halt: z.halt,
      getView: z.getView,
      reset: z.reset,
      mark: (x, y) => setPing((p) => ({ x, y, n: (p?.n ?? 0) + 1 })),
      openStore: (n, delayMs = 1000) => {
        // After the flight there has landed (any view change closes cards).
        window.clearTimeout(openTimer.current)
        openTimer.current = window.setTimeout(() => {
          const p = data.storePoints[n]
          if (p) setActive(storeActive(n, p))
        }, delayMs)
      },
    }

  useEffect(() => {
    if (initialView) z.setView(initialView)
    // Only on mount: later link changes come from this map itself.
  }, [])

  // Report zoom/pan changes once they settle.
  useEffect(() => {
    if (!onViewChange) return
    const t = window.setTimeout(() => onViewChange(z.view), 250)
    return () => window.clearTimeout(t)
  }, [z.view.x, z.view.y, z.view.w])

  // A pinned card closes on a tap outside the map or on Escape.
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

  // Any zoom or pan moves the map out from under an open card; so does picking up a tool.
  // (Only when a card is open: a no-op update on every frame of a flight piles
  // up as nested updates while a trip flies the map around.)
  // A store card rides along with its store instead, and closes only once the store leaves the view.
  useEffect(() => {
    if (!active) return
    if (active.kind !== 'store' || active.mx === undefined || active.my === undefined) return setActive(null)
    const v = z.view
    const out = active.mx < v.x || active.mx > v.x + v.w || active.my < v.y || active.my > v.y + v.h
    if (out) setActive(null)
  }, [z.view.x, z.view.y, z.view.w])
  useEffect(() => {
    if (active) setActive(null)
  }, [tool?.id])

  const pointFor = (e: { clientX: number; clientY: number }) => {
    const rect = wrapRef.current!.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  // Where a map point sits on screen, in pixels from the wrapper's corner.
  const pointForMap = (mx: number, my: number) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const wrap = wrapRef.current!.getBoundingClientRect()
    const k = rect.width / z.view.w
    return { x: rect.left - wrap.left + (mx - z.view.x) * k, y: rect.top - wrap.top + (my - z.view.y) * k }
  }
  const pointForRegion = (region: MapRegion) => pointForMap(region.centroid[0], region.centroid[1])
  const storeActive = (n: string, p: [number, number], kbd?: boolean): Active => ({ id: n, x: 0, y: 0, mx: p[0], my: p[1], pinned: true, kind: 'store', kbd })
  // A store dot or territory cell was clicked: open its card beside the store
  // itself, not the click, so the card never covers the store's pin (a big
  // territory can be clicked far from its store). A store off screen is
  // brought into view first. Clicking the open store again closes it.
  const openStore = (n: string, e: { clientX: number; clientY: number }) => {
    window.clearTimeout(openTimer.current)
    if (active?.kind === 'store' && active.id === n) return setActive(null)
    const p = data.storePoints[n]
    if (!p) return setActive({ id: n, ...pointFor(e), pinned: true, kind: 'store' })
    const v = z.view
    const m = v.w * 0.08
    const onScreen = p[0] > v.x + m && p[0] < v.x + v.w - m && p[1] > v.y + m && p[1] < v.y + v.h - m
    if (onScreen) return setActive(storeActive(n, p))
    // Any view change closes cards, so slide over first, then open once it lands.
    const ms = reduceMotion ? 0 : 450
    z.flyTo(p[0], p[1], VIEW_W / v.w, ms)
    openTimer.current = window.setTimeout(() => {
      setActive(storeActive(n, p))
    }, ms + 60)
  }
  // Keep a keyboard-focused state on screen while zoomed in.
  const revealRegion = (region: MapRegion) => {
    const [cx, cy] = region.centroid
    const v = z.view
    if (cx >= v.x && cx <= v.x + v.w && cy >= v.y && cy <= v.y + v.h) return
    z.setView({ ...v, x: cx - v.w / 2, y: cy - v.h / 2 })
  }

  const regionProps = (region: MapRegion, inset: boolean) => ({
    role: inset ? undefined : 'button',
    tabIndex: inset ? -1 : 0,
    'aria-label': inset ? undefined : `${region.name}: ${view.describe(region, data)}`,
    'aria-expanded': inset ? undefined : Boolean(active?.pinned && !active.kind && active.id === region.id),
    // Cards open on a click or tap (or Enter), not on hover: on a map this busy,
    // hover cards popped up constantly. Keyboard focus just keeps the state in view.
    onFocus: (e: React.FocusEvent<SVGElement>) => {
      if (inset || !e.currentTarget.matches(':focus-visible')) return
      revealRegion(region)
    },
    onClick: (e: React.MouseEvent) => {
      const same = active?.pinned && !active.kind && active.id === region.id
      setActive(same ? null : { id: region.id, ...pointFor(e), pinned: true })
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      lastFocusRef.current = e.currentTarget
      setActive({ id: region.id, ...pointForRegion(region), pinned: true, kbd: true })
    },
  })

  const { map } = data
  const dc = map.regions.find((r) => r.id === 'DC')
  const activeRegion = active && !active.kind ? map.regions.find((r) => r.id === active.id) : undefined
  // On the atlas, bag pages open in a new tab so the map stays where it is.
  const openBag = (id: string) => window.open(`${import.meta.env.BASE_URL}encyclopedia/${id}`, '_blank', 'noopener')

  // One copy of the map; scale > 1 is the Northeast inset, whose strokes are
  // shrunk so they render at the same visual weight.
  const Guide = guide
  const renderCopy = (scale: number) => {
    const inset = scale !== 1
    const k = scale * zoom
    const ctx: DrawContext = { data, scale, inset, zoom, openBag, openStore, activeStore: active?.kind === 'store' ? active.id : undefined, flyTo: z.flyTo, view: inset ? NE_CROP : z.view, unitPx, layers: layerIds, viewId: view.id }
    const stateProps = (region: MapRegion) => {
      // This is the whole map, so every state answers, bag or not.
      const interactive = true
      return {
        ...(interactive ? regionProps(region, inset || region.id === 'DC') : { 'aria-hidden': true as const }),
        className: `${interactive ? 'cursor-pointer hover:brightness-75' : 'pointer-events-none'} outline-none transition-[fill,filter] duration-150`,
        style: { fill: view.fill(region, data) },
        stroke: NOBAG.outline,
        strokeOpacity: NOBAG.outlineOpacity,
        strokeLinejoin: 'round' as const,
      }
    }
    return (
      <g>
        {map.regions.map((region) =>
          region.id === 'DC' ? null : <path key={region.id} d={region.d} strokeWidth={NOBAG.outlineWidth / k} {...stateProps(region)} />,
        )}
        <path d={map.nation} fill="none" className="stroke-[var(--tj-ink)] pointer-events-none" strokeWidth={1.2 / k} strokeLinejoin="round" />
        {activeRegion && activeRegion.id !== 'DC' && (
          <>
            <clipPath id={inset ? 'atlas-active-clip-inset' : 'atlas-active-clip'}>
              <path d={activeRegion.d} />
            </clipPath>
            <path
              d={activeRegion.d}
              fill="none"
              clipPath={`url(#${inset ? 'atlas-active-clip-inset' : 'atlas-active-clip'})`}
              className="pointer-events-none"
              stroke={NOBAG.outline}
              strokeWidth={4 / k}
              strokeLinejoin="round"
            />
          </>
        )}
        {dc &&
          (inset ? (
            <path d={starPath(dc.centroid[0], dc.centroid[1], 6)} {...stateProps(dc)} strokeWidth={(activeRegion?.id === 'DC' ? 2 : 1) / scale} />
          ) : (
            <circle cx={dc.centroid[0]} cy={dc.centroid[1]} r={2.6 / zoom} {...stateProps(dc)} strokeWidth={(activeRegion?.id === 'DC' ? 2 : 1) / k} />
          ))}
        {overlays.map(({ id, Draw }) => (
          <g key={id} data-overlay={id}>
            <Draw {...ctx} />
          </g>
        ))}
        {/* The store whose card is open gets a red pin, whatever opened it and even with Stores off. */}
        {active?.kind === 'store' && data.storePoints[active.id] && (
          <StorePin x={data.storePoints[active.id][0]} y={data.storePoints[active.id][1]} k={scale * zoom} pulse={!reduceMotion} />
        )}
        {Guide && !inset && (
          <g data-guide>
            <Guide {...ctx} />
          </g>
        )}
        {tool?.Draw && !inset && (
          <g data-tool={tool.id}>
            <tool.Draw {...ctx} />
          </g>
        )}
      </g>
    )
  }

  return (
    <div ref={wrapRef} className="relative" onKeyDown={z.onKeyDown}>
      {/* A double ink neatline frames the map, like an engraved map's border. */}
      <div className="relative border-2 border-[var(--tj-ink)] p-[3px] shadow-[3px_3px_0_var(--tj-ink)]">
      <div className="border border-[var(--tj-ink)]/60">
      <svg
        ref={svgRef}
        viewBox={`${z.view.x} ${z.view.y} ${z.view.w} ${z.view.h}`}
        className="w-full h-auto block select-none"
        role="group"
        aria-label="Map of US states. Scroll or pinch to zoom, drag to move, tab through the states and press Enter for a state's bags."
        style={{ touchAction: zoom > 1.01 ? 'none' : 'pan-y', cursor: z.dragging ? 'grabbing' : tool ? 'crosshair' : zoom > 1.01 ? 'grab' : undefined }}
        {...z.handlers}
        onPointerMove={(e) => {
          z.handlers.onPointerMove(e)
          if (onHover && e.pointerType === 'mouse') {
            const p = z.clientToSvg(e.clientX, e.clientY)
            const [x, y] = fromLens(p.x, p.y, lensUp)
            onHover({ x, y })
          }
        }}
        onPointerLeave={() => onHover?.(null)}
        onClickCapture={(e) => {
          z.handlers.onClickCapture(e)
          if (e.defaultPrevented || !tool) return
          // A tool takes the click instead of the state under it (UI inside the map, like the close-up, still works).
          if ((e.target as Element).closest('[data-keep-click]')) return
          e.stopPropagation()
          e.preventDefault()
          const p = z.clientToSvg(e.clientX, e.clientY)
          tool.onClick(...fromLens(p.x, p.y, lensUp))
        }}
      >
        <defs>
          {[
            ['atlas-sticker', 1],
            ['atlas-sticker-inset', LENS_SCALE],
          ].map(([id, s]) => {
            // Sticker border and shadow stay the same on screen at any zoom.
            const k = (s as number) * Math.pow(zoom, 0.8)
            return (
            <filter key={id as string} id={id as string} x="-30%" y="-30%" width="160%" height="160%">
              <feMorphology in="SourceAlpha" operator="dilate" radius={1.6 / k} result="grow" />
              <feFlood floodColor="#fbf5e6" result="paper" />
              <feComposite in="paper" in2="grow" operator="in" result="border" />
              <feMerge result="sticker">
                <feMergeNode in="border" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
              <feDropShadow dx={0.8 / k} dy={1.2 / k} stdDeviation={0.8 / k} floodColor="#2a1f14" floodOpacity={0.45} />
            </filter>
            )
          })}
          {/* Engraved hatching for the contours' far-away areas; stays even on screen at any zoom. */}
          {[
            ['atlas-hatch', zoom],
            ['atlas-hatch-inset', LENS_SCALE * zoom],
            ['atlas-hatch-legend', 1.6],
          ].map(([id, k]) => (
            <pattern key={id as string} id={id as string} patternUnits="userSpaceOnUse" width={4 / (k as number)} height={4 / (k as number)} patternTransform="rotate(45)">
              <line x1={0} y1={0} x2={0} y2={4 / (k as number)} stroke="var(--tj-ink)" strokeOpacity={0.55} strokeWidth={0.9 / (k as number)} />
            </pattern>
          ))}
        </defs>
        {/* Clicks on empty paper close a pinned card. */}
        <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="transparent" onClick={() => setActive(null)} />
        <Sea map={data.map} zoom={zoom} />
        <GraticuleLines map={data.map} zoom={zoom} unitPx={unitPx} />
        {renderCopy(1)}
        <GraticuleLabels view={z.view} zoom={zoom} unitPx={unitPx} />
        {ping && (
          <g key={ping.n} aria-hidden className="pointer-events-none">
            <circle
              cx={ping.x}
              cy={ping.y}
              r={11 / (unitPx * zoom)}
              fill="none"
              stroke="var(--tj-red)"
              strokeWidth={2.5 / (unitPx * zoom)}
              className="motion-safe:animate-ping"
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            />
            <circle cx={ping.x} cy={ping.y} r={11 / (unitPx * zoom)} fill="none" stroke="var(--tj-red)" strokeWidth={2 / (unitPx * zoom)} />
          </g>
        )}

        {/* The Northeast close-up: rises out of its dashed crop rectangle over the
            Atlantic when switched on, and sinks back in when switched off. Zoomed
            in, the map itself is the close-up, so it steps aside. (No compass on the
            atlas: the zoom controls' "show the whole map" button does its job.) */}
        <g className="transition-opacity duration-200" style={zoom > 1.3 ? { opacity: 0, pointerEvents: 'none', visibility: 'hidden' } : undefined}>
          <rect
            x={NE_CROP.x}
            y={NE_CROP.y}
            width={NE_CROP.w}
            height={NE_CROP.h}
            fill="none"
            stroke="var(--tj-ink)"
            strokeWidth={0.8 / zoom}
            strokeDasharray={`${3 / zoom} ${2 / zoom}`}
            className={`transition-opacity duration-500 ${lensUp ? 'opacity-100' : 'opacity-0'} pointer-events-none`}
          />
          <g
            stroke="var(--tj-ink)"
            strokeWidth={0.6 / zoom}
            strokeDasharray={`${3 / zoom} ${2 / zoom}`}
            className={`pointer-events-none transition-opacity duration-500 ${lensUp ? 'opacity-60 delay-300' : 'opacity-0'}`}
          >
            <line x1={NE_CROP.x} y1={NE_CROP.y + NE_CROP.h} x2={LENS.x} y2={LENS.y} />
            <line x1={NE_CROP.x + NE_CROP.w} y1={NE_CROP.y + NE_CROP.h} x2={LENS.x + LENS.w} y2={LENS.y} />
          </g>
          {lensMounted && (
            <g
              aria-hidden
              data-keep-click
              style={{
                transformBox: 'view-box',
                transformOrigin: '0 0',
                transform: lensUp ? 'none' : LENS_CLOSED,
                opacity: lensUp ? 1 : 0,
                transition: reduceMotion ? 'none' : 'transform 520ms cubic-bezier(.2,.9,.25,1.12), opacity 360ms ease',
              }}
              onTransitionEnd={() => !lensOpen && setLensMounted(false)}
            >
              <rect x={LENS.x + 3} y={LENS.y + 3} width={LENS.w} height={LENS.h} fill="var(--tj-ink)" className="pointer-events-none" />
              <rect x={LENS.x} y={LENS.y} width={LENS.w} height={LENS.h} fill="var(--tj-cream)" stroke="var(--tj-ink)" strokeWidth={1.5} />
              <svg x={LENS.x} y={LENS.y} width={LENS.w} height={LENS.h} viewBox={`${NE_CROP.x} ${NE_CROP.y} ${NE_CROP.w} ${NE_CROP.h}`} overflow="hidden">
                <path d={SEA_TINT_D} fill={SEA_TINT.fill} fillOpacity={SEA_TINT.opacity} className="pointer-events-none" />
                {renderCopy(LENS_SCALE)}
              </svg>
              {/* Caption in the box's empty ocean corner. */}
              <text
                x={LENS.x + LENS.w - 8}
                y={LENS.y + LENS.h - 9}
                textAnchor="end"
                className="fill-[var(--tj-ink)] font-[var(--tj-body)] uppercase pointer-events-none"
                style={{ fontSize: 8.5, letterSpacing: '0.3em', fontWeight: 600, opacity: 0.75 }}
              >
                Northeast
              </text>
            </g>
          )}

        </g>
      </svg>
      </div>
      {!hideLocator && <Locator map={data.map} view={z.view} onGo={(x, y) => z.flyTo(x, y, zoom, 600)} />}
      </div>

      {(() => {
        const controls = (
          <ZoomControls
            zoom={zoom}
            onIn={() => z.zoomBy(1.6)}
            onOut={() => z.zoomBy(1 / 1.6)}
            onReset={() => z.flyHome()}
            onJump={(j) => {
              if ('box' in j) return z.flyToBox(j.box)
              // A metro: frame its stores (within j.mi miles of its center).
              const c = toMap(j.center)
              if (!c) return
              const r = j.mi / 3.05
              const pts = Object.values(data.storePoints).filter(([x, y]) => Math.hypot(x - c[0], y - c[1]) <= r)
              const xs = pts.map((p) => p[0])
              const ys = pts.map((p) => p[1])
              const box: [number, number, number, number] = pts.length
                ? [Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2]
                : [c[0] - r, c[1] - r, c[0] + r, c[1] + r]
              z.flyToBox(box)
            }}
            lensOpen={lensOpen}
            onLens={onLens}
            fullscreen={fullscreen}
          />
        )
        return controlsTarget ? createPortal(controls, controlsTarget) : controls
      })()}

      <p className="sr-only" aria-live="polite">
        {activeRegion && (active?.pinned || active?.kbd) ? `${activeRegion.name}: ${view.describe(activeRegion, data)}` : ''}
      </p>

      {activeRegion && wrapRef.current && (
        <RegionCard
          focusFirst={Boolean(active?.pinned && active.kbd)}
          region={activeRegion}
          list={(data.bagsByRegion.get(activeRegion.id) ?? []).map((entry) => ({ entry }))}
          stores={data.stores}
          x={active!.x}
          y={active!.y}
          containerLeft={wrapRef.current.getBoundingClientRect().left}
          containerHeight={wrapRef.current.clientHeight}
          pinned={active!.pinned}
          catalog
          note={(() => {
            const n = data.storesByRegion.get(activeRegion.id)?.length ?? 0
            return n ? `${n} Trader Joe’s store${n === 1 ? '' : 's'}` : 'No Trader Joe’s stores'
          })()}
          newTab
        />
      )}
      {active?.kind === 'store' && wrapRef.current && svgRef.current && (
        <StoreCard
          data={data}
          storeNumber={active.id}
          {...(active.mx !== undefined && active.my !== undefined ? pointForMap(active.mx, active.my) : { x: active.x, y: active.y })}
          containerLeft={wrapRef.current.getBoundingClientRect().left}
          containerTop={wrapRef.current.getBoundingClientRect().top}
          containerWidth={wrapRef.current.clientWidth}
          containerHeight={wrapRef.current.clientHeight}
          focusFirst={Boolean(active.kbd)}
          onClose={() => setActive(null)}
        />
      )}
      {children}
    </div>
  )
}

/** A map pin standing on the open store, with a soft pulse at its foot. Stays the same size on screen. */
function StorePin({ x, y, k, pulse }: { x: number; y: number; k: number; pulse: boolean }) {
  const s = 1.45 / k
  return (
    <g className="pointer-events-none" aria-hidden>
      {pulse && (
        <circle cx={x} cy={y} r={3 / k} fill="none" stroke="var(--tj-red)" strokeWidth={1.4 / k}>
          <animate attributeName="r" values={`${3 / k};${14 / k}`} dur="1.6s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.8;0" dur="1.6s" repeatCount="indefinite" />
        </circle>
      )}
      <ellipse cx={x} cy={y} rx={3.2 / k} ry={1.2 / k} fill="var(--tj-ink)" opacity={0.3} />
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        {/* Ink outside a cream ring, so the pin stands out on red, dark and pale states alike. */}
        <path d="M0 0 L-4.3 -12.1 A5.2 5.2 0 1 1 4.3 -12.1 Z" fill="none" stroke="var(--tj-ink)" strokeWidth={3.4} strokeLinejoin="round" />
        <path d="M0 0 L-4.3 -12.1 A5.2 5.2 0 1 1 4.3 -12.1 Z" fill="var(--tj-red)" stroke="#fbf5e6" strokeWidth={1.3} strokeLinejoin="round" />
        <circle cx={0} cy={-14.2} r={2.1} fill="#fbf5e6" />
      </g>
    </g>
  )
}

const CONTROL =
  'h-9 w-9 flex items-center justify-center border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] text-[var(--tj-ink)] text-xl leading-none font-semibold shadow-[2px_2px_0_var(--tj-ink)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)] disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]'

const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold'

function ZoomControls({
  zoom,
  onIn,
  onOut,
  onReset,
  onJump,
  lensOpen,
  onLens,
  fullscreen,
}: {
  fullscreen?: { on: boolean; toggle: () => void }
  zoom: number
  onIn: () => void
  onOut: () => void
  onReset: () => void
  onJump: (j: Jump) => void
  lensOpen: boolean
  onLens?: (open: boolean) => void
}) {
  return (
    <div className="mt-3 flex flex-col items-center gap-2" role="group" aria-label="Map zoom">
      <div className="flex gap-2">
        <button type="button" aria-label="Zoom in" onClick={onIn} disabled={zoom >= ATLAS_MAX_ZOOM - 0.01} className={CONTROL}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={onOut} disabled={zoom <= 1.01} className={CONTROL}>
          −
        </button>
        <button type="button" aria-label="Show the whole map" title="Show the whole map" onClick={onReset} disabled={zoom <= 1.01} className={CONTROL}>
          <svg aria-hidden viewBox="0 0 16 16" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" />
          </svg>
        </button>
        {fullscreen && (
          <button
            type="button"
            aria-label={fullscreen.on ? 'Leave full screen' : 'Full screen'}
            title={fullscreen.on ? 'Leave full screen (Esc)' : 'Full screen'}
            aria-pressed={fullscreen.on}
            onClick={fullscreen.toggle}
            className={CONTROL}
          >
            <svg aria-hidden viewBox="0 0 16 16" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={1.8}>
              {fullscreen.on ? (
                <path d="M13.5 7H9V2.5M9 7l4.5-4.5M2.5 9H7v4.5M7 9l-4.5 4.5" />
              ) : (
                <path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9" />
              )}
            </svg>
          </button>
        )}
      </div>
      <label className={`flex items-center gap-2 ${SMALL_CAPS}`}>
        <span className="opacity-60">Jump to</span>
        <select
          value=""
          onChange={(e) => {
            const j = JUMPS.find((x) => x.id === e.target.value)
            if (j) onJump(j)
          }}
          className="h-8 border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] px-2 font-[var(--tj-body)] text-sm normal-case tracking-normal shadow-[2px_2px_0_var(--tj-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]"
        >
          <option value="" disabled>
            Choose a place…
          </option>
          {JUMPS.map((j) => (
            <option key={j.id} value={j.id}>
              {j.label}
            </option>
          ))}
        </select>
      </label>
      {onLens && (
        <label className={`flex items-center gap-2 cursor-pointer select-none ${SMALL_CAPS}`}>
          <input type="checkbox" checked={lensOpen} onChange={(e) => onLens(e.target.checked)} className="peer sr-only" />
          <span
            aria-hidden
            className="inline-flex h-3 w-3 shrink-0 items-center justify-center border border-[var(--tj-ink)] bg-[var(--tj-cream)] peer-checked:bg-[var(--tj-red)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--tj-red)]"
          >
            {lensOpen && (
              <svg viewBox="0 0 10 10" width={9} height={9}>
                <path d="M1.6 5.2 L4 7.6 L8.4 2.4" fill="none" stroke="#fbf5e6" strokeWidth={1.6} strokeLinecap="square" />
              </svg>
            )}
          </span>
          Northeast close-up
        </label>
      )}
    </div>
  )
}
