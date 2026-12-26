import { useEffect, useRef, useState, type RefObject } from 'react'

// How hard to push before the page moves on past the map: about eight mouse
// wheel notches, or one long, firm trackpad swipe. A stray flick stays put.
const PUSH_PX = 800
// One event counts for at most this much, so a fast fling can't jump the gate.
const MAX_STEP = 80
// Stop pushing this long and the push starts over.
const RESET_MS = 450

const SCROLLABLE = /(auto|scroll)/

/** Some element between the target and the page can still scroll down (e.g. the Map Key's list). */
function innerCanScroll(target: EventTarget | null) {
  for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && SCROLLABLE.test(getComputedStyle(el).overflowY) && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true
  }
  return false
}

/**
 * Scroll resistance below the map: scrolling down the page stops with the map
 * filling the screen, and only a firm, sustained push carries on to the facts
 * underneath, so a stray swipe while looking at the map doesn't scroll it away.
 * A "keep scrolling" hint fills up while you push. Back at the map, the gate
 * closes again. Mouse wheel and trackpad only: touch, keys and the scrollbar
 * scroll as usual, and the map's own wheel zoom is untouched.
 */
export default function ScrollGate({ anchorRef }: { anchorRef: RefObject<HTMLElement | null> }) {
  const [progress, setProgress] = useState(0)
  const state = useRef({ open: false, passed: false, push: 0, timer: 0 })

  useEffect(() => {
    const s = state.current
    // The gate: the scroll position that puts the map's top at the top of the screen.
    const gate = () => {
      const el = anchorRef.current
      return el ? Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - 12)) : 0
    }
    const settle = () => {
      window.clearTimeout(s.timer)
      s.timer = window.setTimeout(() => {
        s.push = 0
        setProgress(0)
      }, RESET_MS)
    }
    const onWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.deltaY <= 0 || s.open || innerCanScroll(e.target)) return
      const g = gate()
      const y = window.scrollY
      if (y > g + 2) return
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1)
      e.preventDefault()
      // Above the gate (the header still showing): scroll freely, but stop at the map.
      if (y < g - 1) {
        window.scrollTo({ top: Math.min(g, y + px) })
        return
      }
      s.push += Math.min(px, MAX_STEP)
      if (s.push >= PUSH_PX) {
        s.open = true
        s.push = 0
        window.clearTimeout(s.timer)
        setProgress(0)
        window.scrollTo({ top: g + Math.min(px, MAX_STEP) })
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
  )
}
