import { useRef, useState } from 'react'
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
  const imgRef = useRef<HTMLImageElement>(null)
  const [loupe, setLoupe] = useState<Loupe | null>(null)
  const [zoomOn, setZoomOn] = useState(readZoomPref)
  const toggleZoom = () => {
    const next = !zoomOn
    setZoomOn(next)
    if (!next) setLoupe(null)
    try {
      localStorage.setItem(ZOOM_KEY, next ? '1' : '0')
    } catch {
      /* storage blocked: the toggle still works for this visit */
    }
  }
  const aspect = FRAME_ASPECT[model.entry.type] ?? 4 / 5
  const src = angle ? item.photos[angle] : undefined
  // Cross-fade: the outgoing photo stays on top while it fades away and the new one fades in.
  const [shown, setShown] = useState(src)
  const [ghost, setGhost] = useState<string | undefined>()
  if (src !== shown) {
    setGhost(shown)
    setShown(src)
  }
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
          ref={imgRef}
          onMouseMove={(e) => setLoupe(zoomOn && imgRef.current ? loupeAt(imgRef.current, e.clientX, e.clientY) : null)}
          onMouseLeave={() => setLoupe(null)}
          style={{ cursor: 'crosshair' }}
          src={photoUrl(src)}
          alt={alt}
          className={`relative z-0 w-full h-full object-contain p-6 md:p-8 ${multi ? 'px-14! [@media(hover:none)]:px-6!' : ''} motion-safe:animate-[bag-photo-in_480ms_ease-in-out]`}
          draggable={false}
        />
      ) : (
        <div className="relative z-10 w-full h-full flex items-center justify-center px-6 text-center italic opacity-60 text-sm">
          No reference photo on file yet.
        </div>
      )}
      {ghost && ghost !== src && (
        <img
          key={`ghost-${ghost}`}
          src={photoUrl(ghost)}
          alt=""
          aria-hidden
          draggable={false}
          onAnimationEnd={() => setGhost(undefined)}
          className={`pointer-events-none absolute inset-0 z-[1] w-full h-full object-contain p-6 md:p-8 ${multi ? 'px-14! [@media(hover:none)]:px-6!' : ''} animate-[bag-photo-out_480ms_ease-in-out_forwards] motion-reduce:hidden`}
        />
      )}
      {multi && angle && (
        <span className={`${LABEL} absolute z-10 left-3 top-3 bg-[var(--tj-cream)] border border-[var(--tj-ink)] px-2 py-1 text-[0.58rem]`}>
          {angleLabel(item, angle)} · {pos}/{n}
        </span>
      )}
      {src && (
        <button
          type="button"
          role="switch"
          aria-checked={zoomOn}
          aria-label="Zoom loupe"
          title={zoomOn ? 'Zoom on (click to turn off)' : 'Zoom off (click to turn on)'}
          onClick={toggleZoom}
          className={`absolute z-20 right-3 top-3 h-12 w-12 rounded-full flex items-center justify-center border-2 border-[var(--tj-ink)] transition-[background-color,box-shadow,transform] [@media(hover:none)]:hidden ${FOCUS} ${
            zoomOn
              ? 'bg-[var(--tj-cream)] shadow-[2px_2px_0_var(--tj-ink)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[3px_3px_0_var(--tj-ink)]'
              : 'bg-[var(--tj-cream-dark)] border-[var(--tj-ink)]/40 hover:border-[var(--tj-ink)]'
          }`}
        >
          <svg viewBox="0 0 24 24" aria-hidden className={`h-7 w-7 text-[var(--tj-ink)] transition-opacity ${zoomOn ? '' : 'opacity-40'}`} fill="none" stroke="currentColor" strokeLinecap="round">
            <circle cx="10" cy="10" r="6.25" strokeWidth="2.25" />
            <path d="M14.75 14.75 L20.5 20.5" strokeWidth="3" />
            {zoomOn && <path d="M10 7.25v5.5M7.25 10h5.5" strokeWidth="1.75" />}
          </svg>
          {!zoomOn && <span aria-hidden className="absolute h-1 w-9 bg-[var(--tj-red)] -rotate-45 rounded-full" />}
        </button>
      )}
      {loupe && src && (
        <span
          aria-hidden
          className="pointer-events-none absolute z-30 rounded-full border-2 border-[var(--tj-ink)] bg-[var(--tj-cream-dark)] bg-no-repeat shadow-[3px_3px_0_var(--tj-ink)] [@media(hover:none)]:hidden"
          style={{
            width: LOUPE_PX,
            height: LOUPE_PX,
            left: loupe.x - LOUPE_PX / 2,
            top: loupe.y - LOUPE_PX / 2,
            backgroundImage: `url(${photoUrl(src)})`,
            backgroundSize: `${loupe.w * LOUPE_ZOOM}px ${loupe.h * LOUPE_ZOOM}px`,
            backgroundPosition: `${LOUPE_PX / 2 - loupe.u * loupe.w * LOUPE_ZOOM}px ${LOUPE_PX / 2 - loupe.v * loupe.h * LOUPE_ZOOM}px`,
          }}
        />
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

const ZOOM_KEY = 'bag-zoom'
function readZoomPref() {
  try {
    return localStorage.getItem(ZOOM_KEY) !== '0'
  } catch {
    return true
  }
}

const LOUPE_PX = 180
const LOUPE_ZOOM = 2.5
/** x/y: cursor in frame coords; u/v: cursor as a fraction of the drawn photo; w/h: drawn photo size. */
type Loupe = { x: number; y: number; u: number; v: number; w: number; h: number }

const alphaCache = new WeakMap<HTMLImageElement, { data: Uint8ClampedArray; w: number; h: number } | null>()

/** True when (u, v) lands on an opaque pixel, so the loupe skips the see-through background around a cutout. */
function onBag(img: HTMLImageElement, u: number, v: number) {
  let a = alphaCache.get(img)
  if (a === undefined) {
    const w = 160
    const h = Math.max(1, Math.round((160 * img.naturalHeight) / img.naturalWidth))
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })
    try {
      ctx!.drawImage(img, 0, 0, w, h)
      a = { data: ctx!.getImageData(0, 0, w, h).data, w, h }
    } catch {
      a = null // can't read the pixels (cross-origin), so allow the whole photo
    }
    alphaCache.set(img, a)
  }
  if (!a) return true
  const x = Math.min(a.w - 1, Math.floor(u * a.w))
  const y = Math.min(a.h - 1, Math.floor(v * a.h))
  return a.data[(y * a.w + x) * 4 + 3] > 40
}

/** Where the cursor sits on the photo as drawn by object-contain inside the img's padding, or null when it's off the bag. */
function loupeAt(img: HTMLImageElement, cx: number, cy: number): Loupe | null {
  const r = img.getBoundingClientRect()
  const cs = getComputedStyle(img)
  const pl = parseFloat(cs.paddingLeft)
  const pt = parseFloat(cs.paddingTop)
  const bw = r.width - pl - parseFloat(cs.paddingRight)
  const bh = r.height - pt - parseFloat(cs.paddingBottom)
  if (!img.naturalWidth || bw <= 0 || bh <= 0) return null
  const scale = Math.min(bw / img.naturalWidth, bh / img.naturalHeight)
  const w = img.naturalWidth * scale
  const h = img.naturalHeight * scale
  const u = (cx - (r.left + pl + (bw - w) / 2)) / w
  const v = (cy - (r.top + pt + (bh - h) / 2)) / h
  if (u < 0 || u > 1 || v < 0 || v > 1 || !onBag(img, u, v)) return null
  const frame = img.parentElement!.getBoundingClientRect()
  return { x: cx - frame.left, y: cy - frame.top, u, v, w, h }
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
