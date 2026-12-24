import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { EncyclopediaBag } from '../../../types'
import { photoUrl } from '../../../bagPhotos'
import { type Neighbors, buildModel, shortName } from './model'
import { FOCUS, FingerIcon, LABEL, NUDGE_L, NUDGE_R } from './ui'

/** Where a neighbor links; the Pantry's diary pages link to Parker's own bag pages instead. */
export type HrefFor = (entry: EncyclopediaBag) => string
const encyclopediaHref: HrefFor = (e) => `/encyclopedia/${e.id}`

/** What the two directions are called; Parker's diary pages say "Later bag" and "Earlier bag". */
export type NavLabels = { prev: string; next: string; prevShort?: string; nextShort?: string }
const DEFAULT_LABELS: NavLabels = { prev: 'Previous bag', next: 'Next bag', prevShort: 'Prev bag', nextShort: 'Next bag' }

function BagLink({ entry, dir, className, children, hrefFor, labels }: { entry: EncyclopediaBag; dir: 'prev' | 'next'; className: string; children: ReactNode; hrefFor: HrefFor; labels: NavLabels }) {
  return (
    <Link to={hrefFor(entry)} rel={dir} aria-label={`${dir === 'prev' ? labels.prev : labels.next}: ${shortName(entry)}`} className={className}>
      {children}
    </Link>
  )
}

/** Previous / next bag at the end of the entry, with the position in its section between them. */
export function EndBar({ nb, ref, hrefFor = encyclopediaHref, labels = DEFAULT_LABELS }: { nb: Neighbors; ref?: React.Ref<HTMLElement>; hrefFor?: HrefFor; labels?: NavLabels }) {
  return (
    <nav ref={ref} aria-label="Browse bags" className="mt-16 pt-3 border-t border-[var(--tj-ink)]/50 grid grid-cols-2 md:grid-cols-[1fr_auto_1fr] items-center gap-3">
      <NeighborCard entry={nb.prev} dir="prev" hrefFor={hrefFor} labels={labels} />
      <p className={`${LABEL} hidden md:block text-center opacity-60 whitespace-nowrap text-[0.72rem]!`}>
        {nb.here ? `${nb.here.index} of ${nb.here.total} ${nb.here.section}` : ''}
      </p>
      <NeighborCard entry={nb.next} dir="next" hrefFor={hrefFor} labels={labels} />
    </nav>
  )
}

function NeighborCard({ entry, dir, hrefFor, labels }: { entry?: EncyclopediaBag; dir: 'prev' | 'next'; hrefFor: HrefFor; labels: NavLabels }) {
  if (!entry) return <span aria-hidden />
  const left = dir === 'prev'
  const it = buildModel(entry).items[0]
  const thumb = it?.photos.front ?? it?.thumb
  return (
    <BagLink
      entry={entry}
      dir={dir}
      hrefFor={hrefFor}
      labels={labels}
      className={`group flex items-center gap-3 min-h-16 px-3 py-2 border-2 border-transparent rounded-sm hover:border-[var(--tj-ink)] hover:bg-[var(--tj-cream)] hover:shadow-[3px_3px_0_var(--tj-ink)] active:translate-x-px active:translate-y-px active:shadow-none transition-[border-color,background-color,box-shadow] ${
        left ? '' : 'flex-row-reverse text-right'
      } ${FOCUS}`}
    >
      <FingerIcon dir={left ? 'left' : 'right'} className={`h-5 shrink-0 ${left ? NUDGE_L : NUDGE_R}`} />
      {thumb && (
        <img src={photoUrl(thumb)} alt="" loading="lazy" className="hidden sm:block h-14 w-12 object-contain shrink-0 drop-shadow-[0_2px_1px_rgba(42,31,20,0.35)]" />
      )}
      <span className="min-w-0 flex flex-col">
        <span className={`${LABEL} text-[0.58rem]! text-[var(--tj-red)]`}>{left ? labels.prev : labels.next}</span>
        <span className="mt-0.5 font-[var(--tj-body)] font-semibold uppercase tracking-[0.14em] text-[0.75rem] md:text-[0.85rem] leading-snug underline decoration-[var(--tj-ink)]/30 underline-offset-4 group-hover:decoration-[var(--tj-red)] group-hover:text-[var(--tj-red)] line-clamp-2">
          {shortName(entry)}
        </span>
      </span>
    </BagLink>
  )
}

/** The page column leaves a 9rem gutter each side from lg up; these sit centered in it. */
export const GUTTERED = 'lg:max-w-[min(72rem,calc(100vw-18rem))]'

/** Prev / next bag pinned in the side margins; they hide while the end bar is on screen.
 *  Both sides hang from their label row (not their middle), so they line up when one name wraps. */
export function MarginNav({ nb, visible, hrefFor = encyclopediaHref, labels = DEFAULT_LABELS }: { nb: Neighbors; visible: boolean; hrefFor?: HrefFor; labels?: NavLabels }) {
  const hide = visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
  const side = (dir: 'prev' | 'next') => {
    const b = dir === 'prev' ? nb.prev : nb.next
    if (!b) return null
    const left = dir === 'prev'
    return (
      <BagLink
        entry={b}
        dir={dir}
        hrefFor={hrefFor}
        labels={labels}
        className={`group fixed top-1/2 -translate-y-4 z-40 hidden lg:flex flex-col items-center w-28 transition-[opacity,transform] duration-300 motion-reduce:transition-opacity ${hide} ${
          visible ? '' : left ? 'motion-safe:-translate-x-3' : 'motion-safe:translate-x-3'
        } ${FOCUS}`}
      >
        <span className={`flex items-center gap-1.5 ${left ? 'flex-row-reverse' : ''}`}>
          <span className={`${LABEL} text-[0.62rem]! tracking-[0.18em]! whitespace-nowrap text-[var(--tj-red)]`}>{left ? (labels.prevShort ?? labels.prev) : (labels.nextShort ?? labels.next)}</span>
          <FingerIcon dir={left ? 'left' : 'right'} className={`h-4 shrink-0 ${left ? NUDGE_L : NUDGE_R}`} />
        </span>
        <span className={`${LABEL} mt-2 text-[0.72rem]! tracking-[0.12em]! text-center leading-snug text-balance break-words group-hover:text-[var(--tj-red)] group-hover:underline underline-offset-4`}>
          {shortName(b)}
        </span>
      </BagLink>
    )
  }
  return (
    <div className="contents" style={{ ['--edge' as string]: 'calc((100vw - min(72rem, 100vw - 18rem)) / 4 - 3.5rem)' }}>
      <div className="[&>a]:left-[var(--edge)]" inert={!visible}>{side('prev')}</div>
      <div className="[&>a]:right-[var(--edge)]" inert={!visible}>{side('next')}</div>
    </div>
  )
}

/** True while the element is on screen. */
export function useInView(ref: React.RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return inView
}
