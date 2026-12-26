import { useId, useState, type ReactNode } from 'react'
import type { AtlasData, AtlasOverlay, AtlasView } from './types'
import { OVERLAY_GROUPS } from './types'

const OPEN_KEY = 'atlas-key-open'
const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold'

/**
 * The atlas's legend box, styled like an old map's key: pick a view, switch
 * overlays on and off, and read the legend and one-line finding for what's
 * showing. Collapses to its title bar.
 */
export default function MapKey({
  data,
  views,
  overlays,
  viewId,
  onView,
  on,
  onToggle,
  className = '',
  extra,
}: {
  data: AtlasData
  views: AtlasView[]
  overlays: AtlasOverlay[]
  viewId: string
  onView: (id: string) => void
  on: Set<string>
  onToggle: (id: string, on: boolean) => void
  className?: string
  /** Extra sections at the bottom (e.g. tools). */
  extra?: ReactNode
}) {
  // Starts open; a visitor's own choice is remembered.
  const [open, setOpenState] = useState(() => {
    try {
      const saved = localStorage.getItem(OPEN_KEY)
      if (saved) return saved === '1'
    } catch {}
    return true
  })
  const setOpen = (f: (o: boolean) => boolean) =>
    setOpenState((o) => {
      const next = f(o)
      try {
        localStorage.setItem(OPEN_KEY, next ? '1' : '0')
      } catch {}
      return next
    })
  const bodyId = useId()
  const view = views.find((v) => v.id === viewId) ?? views[0]
  const finding = view.finding?.(data)
  return (
    <section
      aria-label="Map key"
      className={`border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] text-[var(--tj-ink)] ${className}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]"
      >
        <span className="text-[var(--tj-red)] text-xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
          Map Key
        </span>
        <svg aria-hidden viewBox="0 0 10 10" width={10} height={10} className={`transition-transform ${open ? '' : 'rotate-180'}`}>
          <path d="M1.5 6.5 L5 3 L8.5 6.5" fill="none" stroke="currentColor" strokeWidth={1.6} />
        </svg>
      </button>
      <div id={bodyId} hidden={!open} className="min-h-0 flex-1 border-t border-[var(--tj-ink)]/40 px-3 pt-2.5 pb-3 overflow-y-auto">
        {views.length > 1 && (
          <fieldset className="mb-3">
            <legend className={`${SMALL_CAPS} opacity-60 mb-1.5`}>View</legend>
            <ul className="space-y-1">
              {views.map((v) => (
                <li key={v.id}>
                  {/* `relative` keeps the hidden input inside its row, so it scrolls with the list; otherwise focusing it
                      scrolls the page to where the row would be if the list weren't scrolled. */}
                  <label className="relative flex items-center gap-2 cursor-pointer select-none font-[var(--tj-body)] text-sm">
                    <input type="radio" name={`${bodyId}-view`} checked={v.id === view.id} onChange={() => onView(v.id)} className="peer sr-only" />
                    <span
                      aria-hidden
                      className="h-3 w-3 shrink-0 rounded-full border border-[var(--tj-ink)] bg-[var(--tj-cream)] peer-checked:bg-[var(--tj-red)] peer-checked:shadow-[inset_0_0_0_2px_var(--tj-cream)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--tj-red)]"
                    />
                    <span className={v.id === view.id ? 'font-semibold' : ''}>{v.label}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        <ul className={`${SMALL_CAPS} flex flex-col gap-1.5`}>{view.legend(data)}</ul>
        {finding && <p className="mt-2 font-[var(--tj-body)] italic text-[0.8rem] leading-snug opacity-80">{finding}</p>}

        {OVERLAY_GROUPS.map((group) => (
        <fieldset key={group} className="mt-3 border-t border-[var(--tj-ink)]/25 pt-2.5">
          <legend className={`${SMALL_CAPS} opacity-60 mb-1.5 float-left w-full`}>{group}</legend>
          <ul className="clear-both space-y-1.5">
            {overlays.filter((o) => o.group === group).map((o) => {
              const checked = on.has(o.id)
              return (
                <li key={o.id}>
                  <label className={`relative flex items-center gap-2 cursor-pointer select-none ${SMALL_CAPS}`}>
                    <input type="checkbox" checked={checked} onChange={(e) => onToggle(o.id, e.target.checked)} className="peer sr-only" />
                    <span
                      aria-hidden
                      className="inline-flex h-3 w-3 shrink-0 items-center justify-center border border-[var(--tj-ink)] bg-[var(--tj-cream)] peer-checked:bg-[var(--tj-red)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--tj-red)]"
                    >
                      {checked && (
                        <svg viewBox="0 0 10 10" width={9} height={9}>
                          <path d="M1.6 5.2 L4 7.6 L8.4 2.4" fill="none" stroke="#fbf5e6" strokeWidth={1.6} strokeLinecap="square" />
                        </svg>
                      )}
                    </span>
                    {o.icon}
                    <span>{o.label}</span>
                  </label>
                  {checked && o.legend && <ul className={`${SMALL_CAPS} mt-1 ml-5 flex flex-col gap-1 opacity-85`}>{o.legend(data)}</ul>}
                </li>
              )
            })}
          </ul>
        </fieldset>
        ))}
        {extra}
      </div>
    </section>
  )
}
