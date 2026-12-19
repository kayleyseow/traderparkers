import { useEffect, useRef } from 'react'
import { type Angle, photoUrl } from '../../../bagPhotos'
import { type Item, type Model, angleLabel } from './model'
import { FOCUS, LABEL } from './ui'

export const photoCount = (m: Model) => m.items.reduce((n, i) => n + i.angles.length, 0)

/** Every photo of the bag in one grid: rows are versions, columns are sides. */
export function SeeAllSheet({
  ref,
  model,
  selected,
  angle,
  onPick,
  onClosed,
}: {
  ref: React.Ref<HTMLDialogElement>
  model: Model
  selected: Item
  angle: Angle | undefined
  onPick: (v: Item, a: Angle) => void
  onClosed: () => void
}) {
  const cols = model.angleColumns
  const inner = useRef<HTMLDialogElement | null>(null)
  useEffect(() => {
    const d = inner.current
    if (!d) return
    const onClose = () => onClosed()
    const onClick = (e: MouseEvent) => {
      if (e.target === d) d.close()
    }
    d.addEventListener('close', onClose)
    d.addEventListener('click', onClick)
    return () => {
      d.removeEventListener('close', onClose)
      d.removeEventListener('click', onClick)
    }
  }, [onClosed])
  const setRefs = (el: HTMLDialogElement | null) => {
    inner.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) (ref as React.MutableRefObject<HTMLDialogElement | null>).current = el
  }
  const labeled = model.groups.some((g) => g.label)
  const grid = { gridTemplateColumns: `minmax(4rem, 9rem) repeat(${cols.length}, minmax(2.5rem, 4.5rem))` }
  const sideOnly = !(cols.includes('left') && cols.includes('right'))
  return (
    <dialog
      ref={setRefs}
      aria-labelledby="bag-sheet-title"
      className="m-auto max-w-[min(48rem,calc(100vw-1.5rem))] max-h-[88vh] p-0 bg-[var(--tj-cream)] text-[var(--tj-ink)] border-2 border-[var(--tj-ink)] shadow-[6px_6px_0_var(--tj-ink)] backdrop:bg-black/45"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-2 bg-[var(--tj-cream)] border-b border-[var(--tj-ink)]/40">
        <h2 id="bag-sheet-title" className={LABEL}>
          {model.displayName} · every photo
        </h2>
        <form method="dialog">
          <button type="submit" className={`${LABEL} min-h-11 min-w-11 px-2 hover:text-[var(--tj-red)] ${FOCUS}`} aria-label="Close">
            Close ✕
          </button>
        </form>
      </div>
      <div className="px-3 sm:px-4 pb-4 overflow-x-auto">
        <div className="grid gap-x-1 sm:gap-x-2 items-center" style={grid}>
          <span />
          {cols.map((a) => (
            <span key={a} className={`${LABEL} text-[0.55rem] !tracking-[0.06em] opacity-60 text-center py-2`}>
              {sideOnly && (a === 'left' || a === 'right') ? 'Side' : angleLabel({ photos: { left: 'x', right: 'x' } }, a)}
            </span>
          ))}
          {model.groups.map((g) => (
            <div key={g.key} className="contents">
              {labeled && g.label && (
                <p className={`${LABEL} text-[0.58rem] opacity-55 pt-3 pb-1 border-b border-[var(--tj-ink)]/20`} style={{ gridColumn: '1 / -1' }}>
                  {g.label}
                </p>
              )}
              {g.items.map((v) => (
                <div key={v.id} className="contents">
                  <span className={`text-[0.7rem] leading-tight py-1 pr-1 ${v.id === selected.id ? 'font-bold' : ''}`}>{v.name}</span>
                  {cols.map((a) => {
                    const src = v.photos[a]
                    const on = v.id === selected.id && a === angle
                    if (!src) return <span key={a} className="text-center opacity-25" aria-hidden>—</span>
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => onPick(v, a)}
                        aria-label={`${v.name}, ${angleLabel(v, a).toLowerCase()}`}
                        aria-current={on ? 'true' : undefined}
                        className={`group my-1 h-14 flex items-end justify-center pb-1 border-b-2 ${FOCUS} ${
                          on ? 'border-[var(--tj-red)]' : 'border-[var(--tj-ink)]/30'
                        }`}
                      >
                        <img
                          src={photoUrl(src)}
                          alt=""
                          loading="lazy"
                          className={`max-h-full max-w-[90%] object-contain drop-shadow-[0_2px_1px_rgba(42,31,20,0.35)] ${on ? '' : 'opacity-80 group-hover:opacity-100'}`}
                        />
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </dialog>
  )
}
