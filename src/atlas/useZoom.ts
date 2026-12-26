import { useEffect, useRef, useState, type RefObject } from 'react'
import type { View } from '../map/geometry'
import { ATLAS_FULL as FULL_VIEW, ATLAS_H as VIEW_H, ATLAS_W as VIEW_W, clampAtlas as clampView } from './canvas'

// Deep enough to pull apart stores a few blocks from each other in LA or Manhattan.
export const ATLAS_MAX_ZOOM = 64
const TAP_SLOP_PX = 6

/**
 * Zoom and pan for the atlas, on every screen size:
 * - scroll wheel or trackpad pinch zooms around the cursor
 * - drag pans (mouse, pen or one finger); two fingers pinch-zoom
 * - + / − / 0 and the arrow keys work while the map has focus
 * A drag past a few pixels swallows the click, so panning never opens a card.
 */
export function useZoom(svgRef: RefObject<SVGSVGElement | null>, ready: boolean) {
  const [view, setViewState] = useState<View>(FULL_VIEW)
  const viewRef = useRef(view)
  viewRef.current = view
  const setView = (v: View | ((v: View) => View)) =>
    setViewState((cur) => clampView(typeof v === 'function' ? v(cur) : v, ATLAS_MAX_ZOOM))
  const zoom = VIEW_W / view.w

  const clientToSvg = (clientX: number, clientY: number, v = viewRef.current) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const fx = (clientX - rect.left) / rect.width
    const fy = (clientY - rect.top) / rect.height
    return { x: v.x + fx * v.w, y: v.y + fy * v.h }
  }

  /** Zoom by `factor` keeping `center` (map units; default the middle) where it is on screen. */
  const zoomBy = (factor: number, center?: { x: number; y: number }) =>
    setView((v) => {
      const c = center ?? { x: v.x + v.w / 2, y: v.y + v.h / 2 }
      const w = Math.min(VIEW_W, Math.max(VIEW_W / ATLAS_MAX_ZOOM, v.w / factor))
      const k = w / v.w
      return { x: c.x - (c.x - v.x) * k, y: c.y - (c.y - v.y) * k, w, h: (w * VIEW_H) / VIEW_W }
    })

  /** Pan by a fraction of the current view. */
  const panBy = (fx: number, fy: number) => setView((v) => ({ ...v, x: v.x + fx * v.w, y: v.y + fy * v.h }))
  const reset = () => setView(FULL_VIEW)
  // Smooth flights between views (skipped when the visitor prefers reduced motion).
  const anim = useRef(0)
  const animateTo = (target: View, ms = 900) => {
    cancelAnimationFrame(anim.current)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const from = viewRef.current
    const to = clampView(target, ATLAS_MAX_ZOOM)
    if (reduce || ms <= 0) {
      setView(to)
      return
    }
    const t0 = performance.now()
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const e = ease(t)
      // Zoom interpolates in log space so the flight feels even.
      const w = Math.exp(Math.log(from.w) + (Math.log(to.w) - Math.log(from.w)) * e)
      const cx = from.x + from.w / 2 + (to.x + to.w / 2 - from.x - from.w / 2) * e
      const cy = from.y + from.h / 2 + (to.y + to.h / 2 - from.y - from.h / 2) * e
      const h = (w * VIEW_H) / VIEW_W
      setView({ x: cx - w / 2, y: cy - h / 2, w, h })
      if (t < 1) anim.current = requestAnimationFrame(step)
    }
    anim.current = requestAnimationFrame(step)
  }
  /** Center the view on a map point at a given zoom, flying there smoothly. */
  const flyTo = (x: number, y: number, z: number, ms = 900) => {
    const w = VIEW_W / z
    const h = (w * VIEW_H) / VIEW_W
    animateTo({ x: x - w / 2, y: y - h / 2, w, h }, ms)
  }
  const flyHome = (ms = 900) => animateTo(FULL_VIEW, ms)
  /** Stop a flight where it is. */
  const halt = () => cancelAnimationFrame(anim.current)
  /** Fly to fit a box (map units) with a little margin. */
  const flyToBox = ([x0, y0, x1, y1]: [number, number, number, number], ms = 900) => {
    const z = Math.min(VIEW_W / ((x1 - x0) * 1.08), VIEW_H / ((y1 - y0) * 1.08))
    flyTo((x0 + x1) / 2, (y0 + y1) / 2, Math.min(ATLAS_MAX_ZOOM, Math.max(1, z)), ms)
  }

  // Wheel and trackpad pinch (ctrl+wheel) zoom around the cursor; iOS gesture
  // events are canceled so a pinch on the map doesn't zoom Safari.
  useEffect(() => {
    const el = svgRef.current
    if (!el || !ready) return
    // Wheel events arrive faster than frames; fold them into one zoom per frame
    // so the map redraws once per frame instead of once per event.
    let pending = 1
    let at = { x: 0, y: 0 }
    let frame = 0
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const speed = e.ctrlKey ? 100 : e.deltaMode === 1 ? 8 : 400
      pending *= Math.exp(-e.deltaY / speed)
      at = clientToSvg(e.clientX, e.clientY)
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const f = pending
        pending = 1
        zoomBy(f, at)
      })
    }
    const stop = (e: Event) => e.preventDefault()
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', stop)
    el.addEventListener('gesturechange', stop)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', stop)
      el.removeEventListener('gesturechange', stop)
    }
  }, [ready])

  const gesture = useRef({
    pointers: new Map<number, { x: number; y: number }>(),
    startView: FULL_VIEW,
    startDist: 1,
    anchor: { x: 0, y: 0 },
    origin: { x: 0, y: 0 },
    moved: false,
  })
  const [dragging, setDragging] = useState(false)

  const begin = () => {
    const g = gesture.current
    const pts = [...g.pointers.values()]
    g.startView = viewRef.current
    if (pts.length >= 2) {
      const [a, b] = pts
      g.startDist = Math.hypot(a.x - b.x, a.y - b.y) || 1
      g.anchor = clientToSvg((a.x + b.x) / 2, (a.y + b.y) / 2, g.startView)
    } else if (pts.length === 1) g.origin = pts[0]
  }

  const handlers = {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.pointerType !== 'touch' && e.button !== 0) return
      const g = gesture.current
      if (g.pointers.size === 0) g.moved = false
      g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      begin()
    },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
      const g = gesture.current
      if (!g.pointers.has(e.pointerId)) return
      // A mouse button let go outside the window never sends its release; if
      // the button is no longer held, the drag is over. Without this, moving
      // back into the window kept dragging from where the drag began, and the
      // map sprang back.
      if (e.pointerType !== 'touch' && (e.buttons & 1) === 0) return end(e)
      g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const pts = [...g.pointers.values()]
      const rect = svgRef.current!.getBoundingClientRect()
      if (pts.length >= 2) {
        const [a, b] = pts
        const w = g.startView.w / (Math.hypot(a.x - b.x, a.y - b.y) / g.startDist)
        const h = (w * VIEW_H) / VIEW_W
        const fx = ((a.x + b.x) / 2 - rect.left) / rect.width
        const fy = ((a.y + b.y) / 2 - rect.top) / rect.height
        g.moved = true
        setView({ x: g.anchor.x - fx * w, y: g.anchor.y - fy * h, w, h })
      } else if (pts.length === 1 && VIEW_W / g.startView.w > 1.01) {
        const dx = pts[0].x - g.origin.x
        const dy = pts[0].y - g.origin.y
        if (!g.moved && Math.hypot(dx, dy) < TAP_SLOP_PX) return
        // Hold the pointer only once it's a drag, so a plain click still reaches its state.
        if (!g.moved) {
          svgRef.current?.setPointerCapture(e.pointerId)
          setDragging(true)
        }
        g.moved = true
        const k = g.startView.w / rect.width
        setView({ ...g.startView, x: g.startView.x - dx * k, y: g.startView.y - dy * k })
      }
    },
    onPointerUp: (e: React.PointerEvent<SVGSVGElement>) => end(e),
    onPointerCancel: (e: React.PointerEvent<SVGSVGElement>) => end(e),
    // The browser dropped our hold on the pointer (e.g. the window lost focus mid-drag).
    onLostPointerCapture: (e: React.PointerEvent<SVGSVGElement>) => end(e),
    onClickCapture: (e: React.MouseEvent) => {
      if (!gesture.current.moved) return
      gesture.current.moved = false
      e.stopPropagation()
      e.preventDefault()
    },
  }
  const end = (e: React.PointerEvent) => {
    if (!gesture.current.pointers.delete(e.pointerId)) return
    if (gesture.current.pointers.size === 0) setDragging(false)
    begin()
  }

  /** Keyboard zoom and pan while focus is inside the map. */
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return
    const t = e.target as HTMLElement
    if (t.closest('input, select, textarea, [role="dialog"]')) return
    const act: Record<string, () => void> = {
      '+': () => zoomBy(1.5),
      '=': () => zoomBy(1.5),
      '-': () => zoomBy(1 / 1.5),
      _: () => zoomBy(1 / 1.5),
      '0': reset,
      ArrowLeft: () => panBy(-0.15, 0),
      ArrowRight: () => panBy(0.15, 0),
      ArrowUp: () => panBy(0, -0.15),
      ArrowDown: () => panBy(0, 0.15),
    }
    const f = act[e.key]
    if (!f) return
    // Arrows only pan once zoomed in; at full size they stay with the page.
    if (e.key.startsWith('Arrow') && zoom <= 1.01) return
    e.preventDefault()
    f()
  }

  const getView = () => viewRef.current
  return { view, setView, getView, zoom, zoomBy, panBy, reset, flyTo, flyHome, flyToBox, halt, clientToSvg, handlers, onKeyDown, dragging }
}
