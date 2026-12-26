import { useEffect, useRef, useState, type RefObject } from 'react'

// How hard to push before the page moves on past the map: about eight mouse
// wheel notches or a long drag, over at least two separate pushes.
const PUSH_PX = 800
// One event counts for at most this much, so a fast fling can't jump the gate.
const MAX_STEP = 80
// Stop pushing this long and the push starts over.
const RESET_MS = 1800
// One gesture alone (however long a swipe, momentum and all) fills at most this much;
// it takes a second, separate push to go past the map.
const ONE_GESTURE = 0.65
// Wheel events closer together than this belong to one gesture...
const GESTURE_GAP_MS = 220
// ...unless they speed up sharply: a trackpad's momentum only ever slows, so a jump
// means a new swipe, even one started before the last one's momentum ran out. (Not
// within this long of a gesture's start, while a swipe is still speeding up.)
const RAMP_MS = 350
// After a touch, a flick's coasting that runs past the gate is stopped there.
const TOUCH_COAST_MS = 1500

const SCROLLABLE = /(auto|scroll)/

/** The scrolling box (e.g. the Map Key's list) the wheel is over, if any, short of the page itself. */
function innerScroller(target: EventTarget | null): Element | null {
  for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && SCROLLABLE.test(getComputedStyle(el).overflowY)) return el
  }
  return null
}
const onMap = (t: EventTarget | null) => t instanceof Element && !!t.closest('svg[aria-label^="Map of US"]')

/**
 * Scroll resistance below the map: scrolling down the page stops before the facts
 * come into view, so the map stays put, and only a firm push, in two separate
 * goes, carries on, gliding down to the facts. A stray swipe doesn't scroll the map
 * away. A "keep scrolling" hint fills up while you push. Back at the map, the gate
 * closes again. Works for the mouse wheel, trackpads and touch; keys and the
 * scrollbar scroll as usual, and the map's own zoom and pan are untouched.
 * On small screens (`small`), where the Map Key and search sit under the map, the
 * gate is just before the facts so those stay reachable.
 */
export default function ScrollGate({ anchorRef, small = false }: { anchorRef: RefObject<HTMLElement | null>; small?: boolean }) {
  const [progress, setProgress] = useState(0)
  const state = useRef({ open: false, passed: false, push: 0, timer: 0, last: 0, lastPx: 0, began: 0, carry: false, gestures: 0, touchY: 0, touchAt: 0, gliding: false })
  // Sits where the facts begin; the gate keeps it just below the bottom of the screen.
  const factsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const s = state.current
    // The gate: the furthest you can scroll with the facts still out of sight, and
    // (on big screens) never past the map's top, so the map stays on screen.
    const docTop = (el: Element | null) => (el ? el.getBoundingClientRect().top + window.scrollY : 0)
    const gate = () => {
      const facts = docTop(factsRef.current) - window.innerHeight
      const mapTop = small ? Infinity : docTop(anchorRef.current) - 12
      return Math.max(0, Math.round(Math.min(facts, mapTop)))
    }
    const settle = () => {
      window.clearTimeout(s.timer)
      s.timer = window.setTimeout(() => {
        s.push = 0
        s.gestures = 0
        setProgress(0)
      }, RESET_MS)
    }
    const openGate = () => {
      s.open = true
      s.push = 0
      s.gestures = 0
      window.clearTimeout(s.timer)
      setProgress(0)
      // Through the gate: glide straight down to the facts.
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      s.gliding = true
      window.setTimeout(() => (s.gliding = false), 1200)
      window.scrollTo({ top: Math.round(docTop(factsRef.current) - 16), behavior: reduce ? 'auto' : 'smooth' })
    }
    /** A push of `px` at the gate; `fresh` when it starts a new gesture. */
    const push = (px: number, fresh: boolean) => {
      if (fresh) s.gestures++
      s.push += Math.min(px, MAX_STEP)
      if (s.gestures < 2) s.push = Math.min(s.push, PUSH_PX * ONE_GESTURE)
      if (s.push >= PUSH_PX) return openGate()
      setProgress(s.push / PUSH_PX)
      settle()
    }

    const glide = (top: number) => window.scrollTo({ top, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    const onWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || e.ctrlKey || s.open) return
      // Docked, a scroll up glides back to the page header (big screens).
      if (e.deltaY < 0) {
        const g = gate()
        const y = window.scrollY
        if (small || y <= 1 || y > g + 2 || innerScroller(e.target)) return
        e.preventDefault()
        const now = performance.now()
        if (now - s.last > GESTURE_GAP_MS) glide(0)
        s.last = now
        return
      }
      if (e.deltaY === 0) return
      const g = gate()
      const y = window.scrollY
      if (y > g + 2) return
      // Scrolling inside its own box (the Map Key) never counts toward the gate,
      // and at the box's end it stops there instead of spilling onto the page.
      const box = innerScroller(e.target)
      if (box) {
        if (y >= g - 1 && box.scrollTop + box.clientHeight >= box.scrollHeight - 1) e.preventDefault()
        return
      }
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1)
      e.preventDefault()
      const now = performance.now()
      const sped = px > Math.max(6, s.lastPx * 1.6) && now - s.began > RAMP_MS
      const fresh = now - s.last > GESTURE_GAP_MS || sped
      if (fresh) s.began = now
      s.last = now
      s.lastPx = px
      // Above the gate (the header still showing): on big screens one scroll glides
      // the map into its docked spot, filling the window; on small ones it scrolls
      // freely but stops at the gate.
      if (y < g - 1) {
        if (small) window.scrollTo({ top: Math.min(g, y + px) })
        else if (fresh) glide(g)
        s.carry = true
        return
      }
      // The swipe (and its momentum) that brought the page down to the map stops
      // there; only a new push, started at the map, counts toward going past it.
      if (s.carry && !fresh) return
      s.carry = false
      push(px, fresh)
    }

    // Touch: a drag up the page is a push once it reaches the gate; each new touch is a new gesture.
    let touchFresh = false
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      s.touchY = e.touches[0].clientY
      s.touchAt = performance.now()
      touchFresh = true
    }
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1 || s.open || onMap(e.target)) return
      const yNow = e.touches[0].clientY
      const dy = s.touchY - yNow
      s.touchY = yNow
      s.touchAt = performance.now()
      if (dy <= 0) return
      const g = gate()
      if (window.scrollY < g - 1 || window.scrollY > g + 2) return
      const box = innerScroller(e.target)
      if (box && box.scrollTop + box.clientHeight < box.scrollHeight - 1) return
      if (e.cancelable) e.preventDefault()
      push(dy * 1.5, touchFresh)
      touchFresh = false
    }

    const onScroll = () => {
      const g = gate()
      // A flick that coasts past the gate after the finger lifts stops at it.
      if (!s.open && !s.gliding && window.scrollY > g + 2 && performance.now() - s.touchAt < TOUCH_COAST_MS) {
        window.scrollTo({ top: g })
        return
      }
      // Once past, scrolling back up to the map closes the gate again.
      if (!s.open) return
      if (window.scrollY > g + 40) s.passed = true
      else if (s.passed && window.scrollY <= g + 2) {
        s.open = false
        s.passed = false
      }
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(s.timer)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('scroll', onScroll)
    }
  }, [anchorRef, small])

  return (
    <>
    <div ref={factsRef} aria-hidden className="h-0" />
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center transition-opacity duration-300"
      style={{ opacity: progress > 0.04 ? 1 : 0 }}
    >
      <div className="border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] px-4 py-2 shadow-[3px_3px_0_var(--tj-ink)] text-center">
        <p className="font-[var(--tj-body)] tracking-[0.18em] text-[0.65rem] uppercase font-semibold">Keep scrolling for facts ↓</p>
        <div className="mt-1.5 h-1 w-44 border border-[var(--tj-ink)] bg-[var(--tj-cream)]">
          <div className="h-full bg-[var(--tj-red)] transition-[width] duration-100" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      </div>
    </div>
    </>
  )
}
