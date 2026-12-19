import { useRef } from 'react'
import { photoUrl, type Angle } from '../../../bagPhotos'
import { FRAME_ASPECT, type Item, type Model, angleLabel } from './model'
import { FOCUS, LABEL, PanelGrain } from './ui'

/** The bag photo. With more than one view: ‹ › inside the frame (on hover), arrow keys and swipe change the view. */
export function PhotoFrame({
  item,
  angle,
  model,
  onStep,
  className = '',
}: {
  item: Item
  angle: Angle | undefined
  model: Model
  onStep: (dir: 1 | -1) => void
  className?: string
}) {
  const touchX = useRef<number | null>(null)
  const aspect = FRAME_ASPECT[model.entry.type] ?? 4 / 5
  const src = angle ? item.photos[angle] : undefined
  const multi = item.angles.length > 1
  const pos = angle ? item.angles.indexOf(angle) + 1 : 0
  const n = item.angles.length
  const alt = `${model.displayName}${model.single ? '' : `, ${item.name}`}${angle ? `, ${angleLabel(item, angle).toLowerCase()} view` : ''}`
  return (
    <div
      className={`group/frame relative mx-auto w-full bg-[var(--tj-cream-dark)] border-2 border-[var(--tj-ink)] overflow-hidden shadow-[4px_4px_0_var(--tj-ink)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--tj-red)]/50 ${className}`}
      style={{ aspectRatio: aspect, ['--ar' as string]: aspect }}
      tabIndex={multi ? 0 : undefined}
      role={multi ? 'group' : undefined}
      aria-roledescription={multi ? 'photo viewer' : undefined}
      aria-label={multi ? `${alt}. View ${pos} of ${n}. Left and right arrow keys change the view.` : undefined}
      onKeyDown={(e) => {
        if (!multi) return
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault()
          onStep(e.key === 'ArrowRight' ? 1 : -1)
        }
      }}
      onTouchStart={(e) => {
        if (multi) touchX.current = e.touches[0].clientX
      }}
      onTouchEnd={(e) => {
        const x0 = touchX.current
        touchX.current = null
        if (x0 == null) return
        const dx = e.changedTouches[0].clientX - x0
        if (Math.abs(dx) > 40) onStep(dx < 0 ? 1 : -1)
      }}
    >
      <PanelGrain />
      <span className="pointer-events-none absolute inset-2 border border-[var(--tj-ink)]/25 z-10" aria-hidden />
      {src ? (
        <img
          key={src}
          src={photoUrl(src)}
          alt={alt}
          className={`relative z-0 w-full h-full object-contain p-6 md:p-8 ${multi ? 'px-14! [@media(hover:none)]:px-6!' : ''}`}
          draggable={false}
        />
      ) : (
        <div className="relative z-10 w-full h-full flex items-center justify-center px-6 text-center italic opacity-60 text-sm">
          No reference photo on file yet.
        </div>
      )}
      {multi && angle && (
        <span className={`${LABEL} absolute z-10 left-3 top-3 bg-[var(--tj-cream)] border border-[var(--tj-ink)] px-2 py-1 text-[0.58rem]`}>
          {angleLabel(item, angle)} · {pos}/{n}
        </span>
      )}
      {multi && angle && (
        <>
          <ViewArrow dir={-1} label={`Previous view: ${angleLabel(item, item.angles[(pos - 2 + n) % n])}`} onClick={() => onStep(-1)} />
          <ViewArrow dir={1} label={`Next view: ${angleLabel(item, item.angles[pos % n])}`} onClick={() => onStep(1)} />
        </>
      )}
    </div>
  )
}

function ViewArrow({ dir, label, onClick }: { dir: 1 | -1; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`absolute z-20 top-1/2 -translate-y-1/2 ${dir < 0 ? 'left-3' : 'right-3'} h-9 w-9 rounded-full flex items-center justify-center bg-[var(--tj-cream)]/85 border-2 border-[var(--tj-ink)] text-[var(--tj-ink)] text-xl leading-none pb-0.5 shadow-[2px_2px_0_var(--tj-ink)] opacity-0 group-hover/frame:opacity-90 hover:opacity-100! focus-visible:opacity-100 [@media(hover:none)]:hidden hover:bg-[var(--tj-cream)] active:translate-x-px active:shadow-[1px_1px_0_var(--tj-ink)] transition-opacity ${FOCUS}`}
    >
      <span aria-hidden>{dir < 0 ? '‹' : '›'}</span>
    </button>
  )
}

/** Front / Back / Side… thumbnails under the photo. */
export function AngleStrip({ item, angle, onPick }: { item: Item; angle: Angle | undefined; onPick: (a: Angle) => void }) {
  if (item.angles.length < 2) return null
  return (
    <div role="group" aria-label="Views" className="mt-3 flex flex-wrap justify-center gap-1.5">
      {item.angles.map((a) => {
        const on = a === angle
        return (
          <button
            key={a}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(a)}
            className={`w-[3.75rem] min-h-11 flex flex-col items-center gap-0.5 pt-1 pb-0.5 border-2 bg-[var(--tj-cream)] transition-colors ${FOCUS} ${
              on ? 'border-[var(--tj-ink)] shadow-[2px_2px_0_var(--tj-ink)]' : 'border-[var(--tj-ink)]/25 hover:border-[var(--tj-ink)]/70'
            }`}
          >
            <span className="h-8 w-full flex items-center justify-center">
              <img src={photoUrl(item.photos[a]!)} alt="" className="max-h-full max-w-[80%] object-contain" />
            </span>
            <span className={`font-[var(--tj-body)] text-[0.56rem] tracking-[0.14em] uppercase font-semibold ${on ? '' : 'opacity-60'}`}>
              {angleLabel(item, a)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
