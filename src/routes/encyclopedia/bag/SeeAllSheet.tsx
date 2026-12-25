import { useCallback, useEffect, useRef, useState } from 'react'
import { type Angle, photoUrl } from '../../../bagPhotos'
import { type Item, type Model, angleLabel } from './model'
import { FOCUS, LABEL } from './ui'

export const photoCount = (m: Model) => m.items.reduce((n, i) => n + i.angles.length, 0)

// Width / height of a typical cut-out, used until a photo has loaded and told us its own.
const FALLBACK_ASPECT: Record<Angle, number> = { front: 0.72, back: 0.72, left: 0.48, right: 0.48, bottom: 1.78 }
const GAP = 8
const NAME_COL = 112
const NARROW = 560
const MAX_H = 120
const MIN_H = 44

/**
 * Every photo of the bag in one grid: rows are versions, columns are sides.
 *
 * All sides share one scale: front, back and the two sides are drawn at the same height (the bag's height), and the
 * bottom is drawn as wide as the front (its long edge is the bag's width). Each column is as wide as its widest photo
 * at that scale, so the gaps between photos are even. The height is the largest that fits the widest sheet the
 * screen allows, and the sheet then shrinks to fit the photos. A bag with only one side per version is laid out as a
 * wrapping gallery instead of one tall column.
 */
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
  const [width, setWidth] = useState(0)
  const [aspects, setAspects] = useState<Record<string, number>>({})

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

  // Room for photos in the widest sheet the screen allows (48rem, or the screen less its margins), minus the
  // sheet's border and side padding. Measured from the window so the sheet itself can shrink to its photos.
  useEffect(() => {
    const update = () => {
      const vw = window.innerWidth
      setWidth(Math.min(768, vw - 24) - 4 - (vw >= 640 ? 32 : 24))
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  const setRefs = (el: HTMLDialogElement | null) => {
    inner.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) (ref as React.MutableRefObject<HTMLDialogElement | null>).current = el
  }

  const learn = useCallback((src: string, img: HTMLImageElement) => {
    if (!img.naturalWidth || !img.naturalHeight) return
    const r = img.naturalWidth / img.naturalHeight
    setAspects((m) => (m[src] === r ? m : { ...m, [src]: r }))
  }, [])

  const aspectOf = (a: Angle, src: string) => aspects[src] ?? FALLBACK_ASPECT[a]
  // Width of a column per unit of height: its widest photo; the bottom spans the front's width.
  const widest = (a: Angle) =>
    Math.max(0, ...model.items.map((v) => (v.photos[a] ? aspectOf(a, v.photos[a]!) : 0))) || FALLBACK_ASPECT[a]
  const frontish = cols.includes('front') ? widest('front') : cols.includes('back') ? widest('back') : FALLBACK_ASPECT.front
  const colUnits = (a: Angle) => (a === 'bottom' ? frontish : widest(a))

  const narrow = width > 0 && width < NARROW
  const single = model.items.length === 1
  const nameCol = narrow || single ? 0 : NAME_COL
  const gaps = GAP * (cols.length - 1 + (nameCol ? 1 : 0))
  const units = cols.reduce((n, a) => n + colUnits(a), 0)
  const fit = width ? (width - nameCol - gaps) / units : MAX_H
  const h = Math.round(Math.max(MIN_H, Math.min(MAX_H, fit)))
  const grid = {
    gridTemplateColumns: [nameCol ? `${nameCol}px` : '', ...cols.map((a) => `${Math.round(h * colUnits(a))}px`)].join(' ').trim(),
    columnGap: GAP,
  }
  const sideOnly = !(cols.includes('left') && cols.includes('right'))
  const labeled = model.groups.some((g) => g.label)
  // One side per version: a wrapping gallery of captioned photos reads better than a single tall column.
  const gallery = cols.length === 1 && !single
  const tile = narrow ? 92 : 112
  const galleryItems = model.groups.flatMap((g) => g.items.map((v) => ({ v, group: labeled ? g.label : undefined })))
  const perRow = Math.max(1, Math.min(galleryItems.length, Math.floor((width + GAP) / (tile + GAP))))
  const galleryW = perRow * tile + (perRow - 1) * GAP

  return (
    <dialog
      ref={setRefs}
      aria-labelledby="bag-sheet-title"
      className="m-auto w-fit min-w-[min(22rem,calc(100vw-1.5rem))] max-w-[min(48rem,calc(100vw-1.5rem))] max-h-[88vh] p-0 bg-[var(--tj-cream)] text-[var(--tj-ink)] border-2 border-[var(--tj-ink)] shadow-[6px_6px_0_var(--tj-ink)] backdrop:bg-black/45"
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
      {gallery ? (
        <div className="mx-3 sm:mx-4 pb-4 pt-3">
          <div className="flex flex-wrap gap-x-2 gap-y-3" style={{ width: galleryW }}>
            {galleryItems.map(({ v, group }) => {
              const a = cols[0]
              const src = v.photos[a]
              const on = v.id === selected.id && a === angle
              return (
                <div key={v.id} className="flex flex-col items-center" style={{ width: tile }}>
                  {src ? (
                    <button
                      type="button"
                      onClick={() => onPick(v, a)}
                      aria-label={`${v.name}, ${angleLabel(v, a).toLowerCase()}`}
                      aria-current={on ? 'true' : undefined}
                      className={`group w-full flex items-end justify-center pb-1 border-b-2 ${FOCUS} ${on ? 'border-[var(--tj-red)]' : 'border-[var(--tj-ink)]/30'}`}
                      style={{ height: tile + 6 }}
                    >
                      <img
                        src={photoUrl(src)}
                        alt=""
                        loading="lazy"
                        className={`max-h-full max-w-full object-contain drop-shadow-[0_2px_1px_rgba(42,31,20,0.35)] ${on ? '' : 'opacity-80 group-hover:opacity-100'}`}
                      />
                    </button>
                  ) : (
                    <span aria-hidden className="w-full flex items-center justify-center opacity-25" style={{ height: tile + 6 }}>
                      —
                    </span>
                  )}
                  <span className={`mt-1 text-[0.7rem] leading-tight text-center ${v.id === selected.id ? 'font-bold' : ''}`}>{v.name}</span>
                  {group && <span className={`${LABEL} text-[0.5rem] opacity-50 mt-0.5 text-center`}>{group}</span>}
                </div>
              )
            })}
          </div>
        </div>
      ) : (
      <div className="mx-3 sm:mx-4 pb-4 overflow-x-auto">
        <div className="grid justify-center items-end" style={grid}>
          {nameCol > 0 && <span />}
          {cols.map((a) => (
            <span key={a} className={`${LABEL} text-[0.55rem] !tracking-[0.06em] opacity-60 text-center py-2 self-center`}>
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
                  {!single && (
                    <span
                      className={`text-[0.7rem] leading-tight ${nameCol ? 'self-center py-1 pr-1' : 'pt-3 pb-0.5'} ${v.id === selected.id ? 'font-bold' : ''}`}
                      style={nameCol ? undefined : { gridColumn: '1 / -1' }}
                    >
                      {v.name}
                    </span>
                  )}
                  {cols.map((a) => {
                    const src = v.photos[a]
                    const on = v.id === selected.id && a === angle
                    if (!src) {
                      return (
                        <span key={a} className="my-1 flex items-center justify-center opacity-25" style={{ height: h + 6 }} aria-hidden>
                          —
                        </span>
                      )
                    }
                    const size = a === 'bottom' ? { width: Math.round(h * frontish), maxHeight: h } : { height: h }
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => onPick(v, a)}
                        aria-label={`${v.name}, ${angleLabel(v, a).toLowerCase()}`}
                        aria-current={on ? 'true' : undefined}
                        className={`group my-1 flex items-end justify-center pb-1 border-b-2 ${FOCUS} ${
                          on ? 'border-[var(--tj-red)]' : 'border-[var(--tj-ink)]/30'
                        }`}
                        style={{ height: h + 6 }}
                      >
                        <img
                          src={photoUrl(src)}
                          alt=""
                          loading="lazy"
                          onLoad={(e) => learn(src, e.currentTarget)}
                          style={size}
                          className={`max-w-full w-auto object-contain drop-shadow-[0_2px_1px_rgba(42,31,20,0.35)] ${on ? '' : 'opacity-80 group-hover:opacity-100'}`}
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
      )}
    </dialog>
  )
}
