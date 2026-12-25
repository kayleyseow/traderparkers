import { useRef, useState } from 'react'
import { photoUrl, type Angle } from '../../../bagPhotos'
import { FRAME_ASPECT, type Item, type Model, angleLabel, stepItem } from './model'
import { FOCUS, LABEL, PanelGrain } from './ui'

/**
 * The bag photo. With more than one view: ‹ › change it (inside the frame on hover on desktop,
 * beside the frame on phones), as do the arrow keys and a swipe that drags the photo with the finger.
 * A version with a single view steps to the next/previous version instead, when the bag has several.
 */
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
  // Swipe: the photo follows the finger sideways; a vertical drag is left to the page scroll.
  const touch = useRef<{ x: number; y: number; axis: 'x' | 'y' | null } | null>(null)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [ghostX, setGhostX] = useState(0)
  const endDrag = (dx: number) => {
    touch.current = null
    setDragging(false)
    if (Math.abs(dx) > SWIPE_PX) {
      setGhostX(dx)
      onStep(dx < 0 ? 1 : -1)
    } else setGhostX(0)
    setDragX(0)
  }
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
  // ‹ › run through every photo: this version's sides, then on into the next version.
  const multiAngle = item.angles.length > 1 && !!angle
  const pos = angle ? item.angles.indexOf(angle) + 1 : 0
  const n = item.angles.length
  const prevItem = !multiAngle || pos === 1 ? stepItem(model, item, -1) : undefined
  const nextItem = !multiAngle || pos === n ? stepItem(model, item, 1) : undefined
  const multi = multiAngle || !!nextItem
  const alt = `${model.displayName}${model.single ? '' : `, ${item.name}`}${angle ? `, ${angleLabel(item, angle).toLowerCase()} view` : ''}`
  const noun = model.noun.toLowerCase()
  const prevLabel = prevItem
    ? `Previous ${noun}: ${prevItem.name}`
    : multiAngle ? `Previous view: ${angleLabel(item, item.angles[(pos - 2 + n) % n])}` : ''
  const nextLabel = nextItem
    ? `Next ${noun}: ${nextItem.name}`
    : multiAngle ? `Next view: ${angleLabel(item, item.angles[pos % n])}` : ''
  const groupLabel = multiAngle
    ? `${alt}. View ${pos} of ${n}. Left and right arrow keys change the view.`
    : `${alt}. ${model.noun} ${model.items.indexOf(item) + 1} of ${model.items.length}. Left and right arrow keys change the ${noun}.`
  return (
    <div className="w-full flex items-center justify-center gap-2 md:block">
      {multi && <SideArrow dir={-1} label={prevLabel} onClick={() => onStep(-1)} />}
    <div
      className={`group/frame relative mx-auto w-full min-w-0 bg-[var(--tj-cream-dark)] border-2 border-[var(--tj-ink)] overflow-hidden shadow-[4px_4px_0_var(--tj-ink)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--tj-red)]/50 ${className}`}
      style={{ aspectRatio: aspect, ['--ar' as string]: aspect, touchAction: multi ? 'pan-y' : undefined }}
      tabIndex={multi ? 0 : undefined}
      role={multi ? 'group' : undefined}
      aria-roledescription={multi ? 'photo viewer' : undefined}
      aria-label={multi ? groupLabel : undefined}
      onKeyDown={(e) => {
        if (!multi) return
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault()
          onStep(e.key === 'ArrowRight' ? 1 : -1)
        }
      }}
      onTouchStart={(e) => {
        if (multi && e.touches.length === 1) touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null }
      }}
      onTouchMove={(e) => {
        const t = touch.current
        if (!t) return
        const dx = e.touches[0].clientX - t.x
        const dy = e.touches[0].clientY - t.y
        if (!t.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
          t.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
          if (t.axis === 'x') setDragging(true)
        }
        if (t.axis === 'x') setDragX(dx)
      }}
      onTouchEnd={(e) => {
        const t = touch.current
        if (!t) return
        endDrag(t.axis === 'x' ? e.changedTouches[0].clientX - t.x : 0)
      }}
      onTouchCancel={() => endDrag(0)}
    >
      <PanelGrain />
      <span className="pointer-events-none absolute inset-2 border border-[var(--tj-ink)]/25 z-10" aria-hidden />
      {src ? (
        <img
          key={src}
          ref={imgRef}
          onMouseMove={(e) => setLoupe(zoomOn && imgRef.current ? loupeAt(imgRef.current, e.clientX, e.clientY) : null)}
          onMouseLeave={() => setLoupe(null)}
          style={{
            cursor: 'crosshair',
            transform: dragX ? `translateX(${dragX}px)` : undefined,
            opacity: dragX ? Math.max(0.35, 1 - Math.abs(dragX) / 320) : undefined,
            transition: dragging ? 'none' : 'transform 220ms ease-out, opacity 220ms ease-out',
          }}
          src={photoUrl(src)}
          alt={alt}
          className={`relative z-0 w-full h-full object-contain p-6 md:p-8 ${multi ? 'md:[@media(hover:hover)]:px-14!' : ''} motion-safe:animate-[bag-photo-in_480ms_ease-in-out]`}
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
          onAnimationEnd={() => {
            setGhost(undefined)
            setGhostX(0)
          }}
          style={ghostX ? { transform: `translateX(${ghostX}px)`, opacity: 0.5 } : undefined}
          className={`pointer-events-none absolute inset-0 z-[1] w-full h-full object-contain p-6 md:p-8 ${multi ? 'md:[@media(hover:hover)]:px-14!' : ''} animate-[bag-photo-out_480ms_ease-in-out_forwards] motion-reduce:hidden`}
        />
      )}
      {multiAngle && angle && (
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
      {multi && (
        <>
          <ViewArrow dir={-1} label={prevLabel} onClick={() => onStep(-1)} />
          <ViewArrow dir={1} label={nextLabel} onClick={() => onStep(1)} />
        </>
      )}
    </div>
      {multi && <SideArrow dir={1} label={nextLabel} onClick={() => onStep(1)} />}
    </div>
  )
}

const SWIPE_PX = 50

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
      className={`absolute z-20 top-1/2 -translate-y-1/2 ${dir < 0 ? 'left-3' : 'right-3'} h-9 w-9 rounded-full flex items-center justify-center bg-[var(--tj-cream)]/85 border-2 border-[var(--tj-ink)] text-[var(--tj-ink)] text-xl leading-none pb-0.5 shadow-[2px_2px_0_var(--tj-ink)] opacity-0 group-hover/frame:opacity-90 hover:opacity-100! focus-visible:opacity-100 max-md:hidden [@media(hover:none)]:hidden hover:bg-[var(--tj-cream)] active:translate-x-px active:shadow-[1px_1px_0_var(--tj-ink)] transition-opacity ${FOCUS}`}
    >
      <span aria-hidden>{dir < 0 ? '‹' : '›'}</span>
    </button>
  )
}

/** Phones: ‹ › sit beside the frame, always visible, instead of inside it on hover. */
function SideArrow({ dir, label, onClick }: { dir: 1 | -1; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`md:hidden shrink-0 h-9 w-9 rounded-full flex items-center justify-center bg-[var(--tj-cream)] border-2 border-[var(--tj-ink)] text-[var(--tj-ink)] text-xl leading-none pb-0.5 shadow-[2px_2px_0_var(--tj-ink)] active:translate-x-px active:translate-y-px active:shadow-[1px_1px_0_var(--tj-ink)] ${FOCUS}`}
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
