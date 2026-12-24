import type { EncyclopediaBag } from '../../../types'
import type { Angle } from '../../../bagPhotos'
import { type Item, hostname, sourceFor, toParagraphs } from './model'

export const LABEL = 'font-[var(--tj-body)] tracking-[0.22em] text-[0.65rem] uppercase font-semibold'
export const H2 = 'font-[var(--tj-body)] tracking-[0.3em] text-[0.7rem] uppercase font-bold opacity-80'
export const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]'
export const NUDGE_L = 'transition-transform motion-safe:group-hover:-translate-x-1'
export const NUDGE_R = 'transition-transform motion-safe:group-hover:translate-x-1'

const BASE = import.meta.env.BASE_URL

export function FingerIcon({ dir, className = 'h-3' }: { dir: 'left' | 'right'; className?: string }) {
  return <img src={`${BASE}decor/icons/finger-point-${dir}.svg`} alt="" aria-hidden className={`${className} w-auto select-none`} />
}

export function AngleCaption({ item, angle, className = '' }: { item: Item; angle?: Angle; className?: string }) {
  const cap = angle ? item.captions?.[angle] : undefined
  if (!cap) return null
  return <p className={`italic text-sm leading-relaxed opacity-80 ${className}`}>{cap}</p>
}

export function Credit({ item, angle, className = '' }: { item: Item; angle?: Angle; className?: string }) {
  const url = sourceFor(item, angle)
  if (!url) return null
  return (
    <p className={`text-[0.7rem] tracking-wide opacity-55 ${className}`}>
      Photo via{' '}
      <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:opacity-100 hover:text-[var(--tj-red)]">
        {hostname(url)} ↗
      </a>
    </p>
  )
}

export function NoteCallout({ entry }: { entry: EncyclopediaBag }) {
  if (!entry.note) return null
  return (
    <aside role="note" className="border-2 border-[var(--tj-ink)] bg-[var(--tj-cream-dark)] px-5 py-4">
      <p className={`${H2} text-[var(--tj-red)] mb-2`}>Note</p>
      <p className="text-sm leading-relaxed">{entry.note}</p>
      {entry.noteSources?.length ? (
        <p className="mt-2 text-xs opacity-70">
          More context:{' '}
          {entry.noteSources.map((u, i) => (
            <span key={u}>
              {i > 0 && ', '}
              <a href={u} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                {hostname(u)} ↗
              </a>
            </span>
          ))}
        </p>
      ) : null}
    </aside>
  )
}

const CITE_CLASS =
  'font-[var(--tj-body)] tracking-[0.1em] text-[0.55rem] no-underline opacity-75 hover:text-[var(--tj-red)] hover:opacity-100 scroll-mt-24'

/** Turns `[n]` markers in history text into superscript links to the matching source. */
function withCitations(text: string, seen: Set<number>): React.ReactNode[] {
  return text.split(/(\[\d+\])/).map((part, i) => {
    const m = /^\[(\d+)\]$/.exec(part)
    if (!m) return part
    const n = Number(m[1])
    const first = !seen.has(n)
    seen.add(n)
    return (
      <sup key={i} className="ml-px">
        <a id={first ? `cite-${n}` : undefined} href={`#source-${n}`} aria-label={`Source ${n}`} className={CITE_CLASS}>
          [{n}]
        </a>
      </sup>
    )
  })
}

/** Source numbers the history actually cites. */
export function citedSources(text?: string) {
  return new Set([...(text ?? '').matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))
}

function Prose({ title, text, target, cite = false }: { title: string; text?: string; target?: number; cite?: boolean }) {
  const paras = toParagraphs(text, target)
  if (!paras.length) return null
  const seen = new Set<number>()
  return (
    <section>
      <h2 className={`${H2} mb-3`}>{title}</h2>
      {paras.map((p, i) => (
        <p key={i} className={`text-[0.95rem] leading-relaxed ${i ? 'mt-3' : ''}`}>
          {cite ? withCitations(p, seen) : p}
        </p>
      ))}
    </section>
  )
}

export const AboutText = ({ entry }: { entry: EncyclopediaBag }) => <Prose title="About this design" text={entry.design?.blurb} />
export const HistoryText = ({ entry }: { entry: EncyclopediaBag }) => <Prose title="History" text={entry.history} target={9999} cite />

export function SourcesList({ entry }: { entry: EncyclopediaBag }) {
  const refs = entry.references ?? []
  if (!refs.length) return null
  const cited = citedSources(entry.history)
  return (
    <section>
      <h2 className={`${H2} mb-3`}>Sources</h2>
      <ol className="text-xs leading-relaxed space-y-1.5 border-t border-[var(--tj-ink)]/25 pt-3">
        {refs.map((r, i) => {
          const n = i + 1
          return (
            <li key={r.url + i} id={`source-${n}`} className="grid grid-cols-[1.75rem_1fr] gap-1 scroll-mt-24 rounded-[0.2rem]">
              {cited.has(n) ? (
                <a href={`#cite-${n}`} aria-label={`Back to citation ${n}`} className="tabular-nums opacity-55 text-right pr-1 no-underline hover:text-[var(--tj-red)] hover:opacity-100">
                  {n}.
                </a>
              ) : (
                <span className="tabular-nums opacity-55 text-right pr-1">{n}.</span>
              )}
              <a href={r.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 decoration-[var(--tj-ink)]/30 hover:text-[var(--tj-red)] break-words">
                {r.label} <span className="opacity-60">↗</span>
              </a>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function PanelGrain() {
  return (
    <svg aria-hidden xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none mix-blend-multiply opacity-25">
      <defs>
        <filter id="bagPanelGrain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="3" />
          <feColorMatrix type="matrix" values="0 0 0 0 0.22  0 0 0 0 0.16  0 0 0 0 0.10  0 0 0 0.30 0" />
        </filter>
      </defs>
      <rect width="100%" height="100%" filter="url(#bagPanelGrain)" />
    </svg>
  )
}
