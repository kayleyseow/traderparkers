import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export type ScrubberItem = {
  id: string
  label: string
  /** 'section' is a major heading; 'letter' is a sub-divider inside a section */
  kind: 'section' | 'letter'
}

export type ViewSwitch = {
  view: 'gallery' | 'dictionary'
  onChange: (v: 'gallery' | 'dictionary') => void
}

export default function AlphabetScrubber({ items, viewSwitch }: { items: ScrubberItem[]; viewSwitch?: ViewSwitch }) {
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null)
  const visibleRef = useRef(new Set<string>())

  useEffect(() => {
    visibleRef.current.clear()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visibleRef.current.add(entry.target.id)
          else visibleRef.current.delete(entry.target.id)
        }
        const next = items.find((it) => visibleRef.current.has(it.id))
        if (next) setActiveId(next.id)
      },
      { rootMargin: '0px 0px -75% 0px', threshold: 0 },
    )
    for (const item of items) {
      const el = document.getElementById(item.id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [items])

  // Staged swap when the list changes (Gallery <-> Dictionary): fade the old sections
  // out, let the box glide to its new length, then fade the new ones in top to bottom.
  const [shown, setShown] = useState(items)
  const [phase, setPhase] = useState<'in' | 'out'>('in')
  const sig = items.map((i) => i.id).join('|')
  const shownSig = shown.map((i) => i.id).join('|')
  useEffect(() => {
    if (sig === shownSig) {
      setShown(items)
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(items)
      return
    }
    setPhase('out')
    const t = window.setTimeout(() => {
      setShown(items)
      setPhase('in')
    }, 160)
    return () => window.clearTimeout(t)
  }, [sig])

  const innerRef = useRef<HTMLDivElement>(null)
  const [boxH, setBoxH] = useState<number>()
  useLayoutEffect(() => {
    const el = innerRef.current
    if (!el) return
    const measure = () => setBoxH(el.scrollHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [shown.length])

  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setActiveId(id)
    if (typeof window !== 'undefined') {
      history.replaceState(null, '', `#${id}`)
    }
  }

  if (items.length === 0) return null

  return (
    <nav
      aria-label="Encyclopedia section index"
      className="hidden md:block fixed right-3 xl:right-6 2xl:right-10 top-1/2 -translate-y-1/2 z-20 py-1.5 px-1 bg-[var(--tj-cream)]/90 backdrop-blur-sm border-2 border-[var(--tj-ink)] max-h-[85vh] overflow-y-auto overflow-x-hidden"
    >
      {/* The box eases between its Gallery and Dictionary lengths instead of snapping. */}
      <div style={{ height: boxH, transition: boxH === undefined ? undefined : 'height 460ms cubic-bezier(.22,1,.36,1)' }} className="overflow-hidden">
      <div ref={innerRef} className="flex flex-col gap-[2px]">
      {viewSwitch && (
        <div className="mb-1.5 pb-1.5 border-b-2 border-[var(--tj-ink)]">
          {/* iOS-style segmented control: rounded track, a raised thumb that slides. */}
          <div
            role="tablist"
            aria-label="Encyclopedia view"
            className="relative mx-auto w-fit grid grid-cols-[2.15rem_2.15rem] rounded-full bg-[var(--tj-ink)]/15 p-[2px] shadow-[inset_0_1px_2px_rgba(42,31,20,0.25)]"
          >
            <span
              aria-hidden
              className="absolute top-[2px] left-[2px] h-[1.6rem] w-[1.6rem] rounded-full bg-[var(--tj-cream)] shadow-[0_1px_3px_rgba(42,31,20,0.35),0_0_0_0.5px_rgba(42,31,20,0.2)] transition-transform duration-300 ease-[cubic-bezier(.3,1.4,.5,1)]"
              style={{ transform: viewSwitch.view === 'dictionary' ? 'translateX(2.7rem)' : undefined }}
            />
            {(['gallery', 'dictionary'] as const).map((v) => {
              const on = viewSwitch.view === v
              return (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-label={v === 'gallery' ? 'Gallery view' : 'Dictionary view'}
                  title={v === 'gallery' ? 'Gallery' : 'Dictionary'}
                  onClick={() => viewSwitch.onChange(v)}
                  className={`relative z-10 flex items-center ${v === 'gallery' ? 'justify-start pl-[0.425rem]' : 'justify-end pr-[0.425rem]'} h-[1.6rem] w-[2.15rem] rounded-full transition-opacity duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--tj-red)] ${
                    on ? 'text-[var(--tj-ink)]' : 'text-[var(--tj-ink)] opacity-45 hover:opacity-80'
                  }`}
                >
                  {v === 'gallery' ? (
                    <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                      <rect x="0.5" y="0.5" width="4.5" height="4.5" />
                      <rect x="7" y="0.5" width="4.5" height="4.5" />
                      <rect x="0.5" y="7" width="4.5" height="4.5" />
                      <rect x="7" y="7" width="4.5" height="4.5" />
                    </svg>
                  ) : (
                    <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                      <rect x="0" y="1" width="12" height="1.6" />
                      <rect x="0" y="5.2" width="12" height="1.6" />
                      <rect x="0" y="9.4" width="8" height="1.6" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>
          <p aria-hidden className="mt-1 text-center font-[var(--tj-body)] font-semibold uppercase tracking-[0.14em] text-[0.45rem] opacity-70">
            {viewSwitch.view === 'gallery' ? 'Gallery' : 'Dictionary'}
          </p>
        </div>
      )}
      {shown.map((item, idx) => {
        const isActive = item.id === activeId
        const isSection = item.kind === 'section'
        return (
          <button
            key={item.id}
            style={{
              opacity: phase === 'in' ? 1 : 0,
              transform: phase === 'in' ? 'none' : 'translateY(-3px)',
              transition: `opacity ${phase === 'in' ? 260 : 140}ms ease-out ${phase === 'in' ? 60 + idx * 14 : 0}ms, transform 260ms ease-out ${phase === 'in' ? 60 + idx * 14 : 0}ms, background-color 150ms, color 150ms`,
            }}
            type="button"
            onClick={() => jump(item.id)}
            aria-current={isActive ? 'true' : undefined}
            className={[
              'font-[var(--tj-body)] font-semibold uppercase transition-colors',
              isSection
                ? 'tracking-[0.18em] text-[0.5rem] px-1 py-0.5 mt-1 first:mt-0 border-y border-[var(--tj-ink)]/30 leading-tight'
                : 'tracking-[0.05em] text-[0.65rem] px-1 py-0.5 leading-none',
              isActive
                ? 'bg-[var(--tj-ink)] text-[var(--tj-cream)]'
                : 'text-[var(--tj-ink)] hover:bg-[var(--tj-ink)]/10',
            ].join(' ')}
          >
            {isSection ? (
              item.label.split(' ').map((word, i) => (
                <span key={i} className="block">{word}</span>
              ))
            ) : (
              item.label
            )}
          </button>
        )
      })}
      <button
        type="button"
        onClick={() => {
          window.scrollTo({ top: 0, behavior: 'smooth' })
          history.replaceState(null, '', window.location.pathname)
        }}
        aria-label="Back to top"
        className="mt-1.5 pt-1.5 border-t-2 border-[var(--tj-ink)] flex flex-col items-center font-[var(--tj-body)] font-semibold uppercase tracking-[0.18em] text-[0.5rem] leading-tight hover:text-[var(--tj-red)] transition-colors"
      >
        <span aria-hidden className="text-[0.85rem] leading-none">↑</span>
        Top
      </button>
      </div>
      </div>
    </nav>
  )
}
