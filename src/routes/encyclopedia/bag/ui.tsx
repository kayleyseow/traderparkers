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

function Prose({ title, text, target }: { title: string; text?: string; target?: number }) {
  const paras = toParagraphs(text, target)
  if (!paras.length) return null
  return (
    <section>
      <h2 className={`${H2} mb-3`}>{title}</h2>
      {paras.map((p, i) => (
        <p key={i} className={`text-[0.95rem] leading-relaxed ${i ? 'mt-3' : ''}`}>
          {p}
        </p>
      ))}
    </section>
  )
}

export const AboutText = ({ entry }: { entry: EncyclopediaBag }) => <Prose title="About this design" text={entry.design?.blurb} />
export const HistoryText = ({ entry }: { entry: EncyclopediaBag }) => <Prose title="History" text={entry.history} target={9999} />

export function SourcesList({ entry }: { entry: EncyclopediaBag }) {
  const refs = entry.references ?? []
  if (!refs.length) return null
  return (
    <section>
      <h2 className={`${H2} mb-3`}>Sources</h2>
      <ol className="text-xs leading-relaxed space-y-1.5 border-t border-[var(--tj-ink)]/25 pt-3">
        {refs.map((r, i) => (
          <li key={r.url + i} className="grid grid-cols-[1.75rem_1fr] gap-1">
            <span className="tabular-nums opacity-55 text-right pr-1">{i + 1}.</span>
            <a href={r.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 decoration-[var(--tj-ink)]/30 hover:text-[var(--tj-red)] break-words">
              {r.label} <span className="opacity-60">↗</span>
            </a>
          </li>
        ))}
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
