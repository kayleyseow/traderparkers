import { useEffect, useRef, useState, type RefObject } from 'react'

// How hard to push before the page moves on past the map: about eight mouse
// wheel notches, over at least two separate pushes. A stray flick stays put.
const PUSH_PX = 800
// One event counts for at most this much, so a fast fling can't jump the gate.
const MAX_STEP = 80
// Stop pushing this long and the push starts over.
const RESET_MS = 1800
// One gesture alone (however long a swipe, momentum and all) fills at most this much;
// it takes a second, separate push to go past the map.
const ONE_GESTURE = 0.65
// Wheel events closer together than this are one gesture (a swipe and its momentum).
const GESTURE_GAP_MS = 220

const SCROLLABLE = /(auto|scroll)/

/** The scrolling box (e.g. the Map Key's list) the wheel is over, if any, short of the page itself. */
function innerScroller(target: EventTarget | null): Element | null {
  for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && SCROLLABLE.test(getComputedStyle(el).overflowY)) return el
  }
  return null
}

/**
 * Scroll resistance below the map: scrolling down the page stops before the facts
 * come into view, so the map stays put, and only a firm, sustained push carries
 * on, gliding down to the facts. A stray swipe on the map doesn't scroll it away.
 * A "keep scrolling" hint fills up while you push. Back at the map, the gate
 * closes again. Mouse wheel and trackpad only: touch, keys and the scrollbar
 * scroll as usual, and the map's own wheel zoom is untouched.
 */
export default function ScrollGate({ anchorRef }: { anchorRef: RefObject<HTMLElement | null> }) {
  const [progress, setProgress] = useState(0)
  const state = useRef({ open: false, passed: false, push: 0, timer: 0, last: 0, carry: false, gestures: 0 })
  // Sits where the facts begin; the gate keeps it just below the bottom of the screen.
  const factsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const s = state.current
    // The gate: the furthest you can scroll with the facts still out of sight, and
    // never past the map's top, so the map stays on screen (usually: not moving at all).
    const docTop = (el: Element | null) => (el ? el.getBoundingClientRect().top + window.scrollY : 0)
    const gate = () => {
      const facts = docTop(factsRef.current) - window.innerHeight
      const mapTop = docTop(anchorRef.current) - 12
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
    const onWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.deltaY <= 0 || s.open) return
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
      // A gap between events starts a new gesture; a trackpad's momentum keeps
      // sending events after the fingers lift, all part of the same one.
      const now = performance.now()
      const fresh = now - s.last > GESTURE_GAP_MS
      s.last = now
      // Above the gate (the header still showing): scroll freely, but stop at the map.
      if (y < g - 1) {
        window.scrollTo({ top: Math.min(g, y + px) })
        s.carry = true
        return
      }
      // The swipe (and its momentum) that brought the page down to the map stops
      // there; only a new push, started at the map, counts toward going past it.
      if (s.carry && !fresh) return
      s.carry = false
      if (fresh) s.gestures++
      s.push += Math.min(px, MAX_STEP)
      if (s.gestures < 2) s.push = Math.min(s.push, PUSH_PX * ONE_GESTURE)
      if (s.push >= PUSH_PX) {
        s.open = true
        s.push = 0
        s.gestures = 0
        window.clearTimeout(s.timer)
        setProgress(0)
        // Through the gate: glide straight down to the facts.
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        window.scrollTo({ top: Math.round(docTop(factsRef.current) - 16), behavior: reduce ? 'auto' : 'smooth' })
        return
      }
      setProgress(s.push / PUSH_PX)
      settle()
    }
    // Once past, scrolling back up to the map closes the gate again.
    const onScroll = () => {
      if (!s.open) return
      const g = gate()
      if (window.scrollY > g + 40) s.passed = true
      else if (s.passed && window.scrollY <= g + 2) {
        s.open = false
        s.passed = false
      }
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(s.timer)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('scroll', onScroll)
    }
  }, [anchorRef])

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
