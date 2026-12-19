import { useRef, type KeyboardEvent } from 'react'
import { photoUrl } from '../../../bagPhotos'
import type { Item, Model } from './model'
import { FOCUS, LABEL } from './ui'

/** Roving-tabindex radio group: one tab stop, arrow keys move the selection. */
function useRoving<T>(items: T[], selectedIndex: number, onSelect: (item: T) => void) {
  const refs = useRef<(HTMLElement | null)[]>([])
  const focusIdx = selectedIndex >= 0 ? selectedIndex : 0
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    let n = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % items.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + items.length) % items.length
    else if (e.key === 'Home') n = 0
    else if (e.key === 'End') n = items.length - 1
    if (n < 0) return
    e.preventDefault()
    e.stopPropagation()
    onSelect(items[n])
    refs.current[n]?.focus()
  }
  return (i: number) => ({
    ref: (el: HTMLElement | null) => {
      refs.current[i] = el
    },
    role: 'radio' as const,
    'aria-checked': i === selectedIndex,
    tabIndex: i === focusIdx ? 0 : -1,
    onClick: () => onSelect(items[i]),
    onKeyDown: (e: KeyboardEvent) => onKeyDown(e, i),
  })
}

/** ‹ 4 / 14 › beside the color name: steps through versions in shelf order, stopping at either end. */
export function ColorArrows({ model, item, onPick }: { model: Model; item: Item; onPick: (i: Item) => void }) {
  const i = model.items.indexOf(item)
  const noun = model.noun === 'Color' ? 'color' : 'edition'
  const btn = (dir: -1 | 1) => {
    const to = model.items[i + dir]
    const label = to ? `${dir < 0 ? 'Previous' : 'Next'} ${noun}: ${to.name}` : `No ${dir < 0 ? 'previous' : 'next'} ${noun}`
    return (
      <button
        type="button"
        disabled={!to}
        onClick={() => to && onPick(to)}
        aria-label={label}
        title={label}
        className={`h-8 w-8 rounded-full flex items-center justify-center bg-[var(--tj-ink)] text-[var(--tj-cream)] text-lg leading-none pb-0.5 transition-[background-color,opacity,transform] enabled:hover:bg-[var(--tj-red)] enabled:active:translate-y-px disabled:opacity-20 disabled:cursor-default ${FOCUS}`}
      >
        <span aria-hidden>{dir < 0 ? '‹' : '›'}</span>
      </button>
    )
  }
  return (
    <div role="group" aria-label={`Step through ${noun}s`} className="shrink-0 flex items-center gap-1.5">
      {btn(-1)}
      <span className={`${LABEL} text-[0.58rem]! tracking-[0.12em]! opacity-55 tabular-nums min-w-[3.25rem] text-center`}>
        {i + 1} / {model.items.length}
      </span>
      {btn(1)}
    </div>
  )
}

/** Little cut-out bags standing on a shelf line, one shelf per edition or release. */
export function VersionShelf({ model, selected, onSelect }: { model: Model; selected: Item; onSelect: (i: Item) => void }) {
  const items = model.items
  const radio = useRoving(items, items.findIndex((i) => i.id === selected.id), onSelect)
  // Editions (prints, misprints) aren't told apart by color, so name each bag on the shelf.
  const showNames = model.noun === 'Edition'
  let n = -1
  return (
    <div
      role="radiogroup"
      aria-label={`${model.noun === 'Color' ? 'Colors' : 'Editions'} of ${model.displayName}`}
      className="flex flex-wrap items-start gap-x-5 gap-y-4"
    >
      {model.groups.map((g) => (
        <div key={g.key} className="flex flex-col items-center gap-2.5 min-w-0">
          <div className="flex flex-wrap justify-center items-end gap-x-1 border-b-2 border-[var(--tj-ink)] px-1.5">
            {g.items.map((it) => {
              n++
              const on = it.id === selected.id
              const label = [it.name, it.group && it.group !== it.name ? it.group : undefined].filter(Boolean).join(', ')
              return (
                <button
                  key={it.id}
                  type="button"
                  {...radio(n)}
                  aria-label={label}
                  title={label}
                  className={`group relative h-[4.25rem] md:h-[4.75rem] ${showNames ? 'w-14 md:w-16' : 'w-12 md:w-14'} pt-1 pb-1 flex items-end justify-center ${FOCUS}`}
                >
                  {it.thumb && (
                    <img
                      src={photoUrl(it.thumb)}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      className={`max-h-full max-w-full object-contain drop-shadow-[0_2px_1px_rgba(42,31,20,0.35)] transition-[transform,opacity] motion-reduce:transition-none ${
                        on ? '-translate-y-1.5 opacity-100' : 'opacity-75 group-hover:opacity-100 group-hover:-translate-y-0.5'
                      }`}
                    />
                  )}
                  {on && (
                    <span
                      aria-hidden
                      className="absolute left-1/2 -bottom-[0.6rem] -translate-x-1/2 w-0 h-0 border-x-[5px] border-x-transparent border-b-[6px] border-b-[var(--tj-red)]"
                    />
                  )}
                </button>
              )
            })}
          </div>
          {showNames && (
            <div className="flex gap-x-1 px-1.5 -mb-1" aria-hidden>
              {g.items.map((it) => (
                <span
                  key={it.id}
                  className={`w-14 md:w-16 text-center font-[var(--tj-body)] text-[0.54rem] leading-[1.15] tracking-[0.04em] uppercase hyphens-auto ${
                    it.id === selected.id ? 'font-bold' : 'font-semibold opacity-60'
                  }`}
                >
                  {it.name}
                </span>
              ))}
            </div>
          )}
          {g.label && (
            <p className={`${LABEL} text-[0.58rem] opacity-60 text-center`} aria-hidden>
              {g.label}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}
