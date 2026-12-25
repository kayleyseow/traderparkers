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

// The ::before pad widens the tap target on phones without changing how the marker looks.
const CITE_CLASS =
  "relative font-[var(--tj-body)] tracking-[0.1em] text-[0.55rem] no-underline opacity-75 hover:text-[var(--tj-red)] hover:opacity-100 focus-visible:opacity-100 scroll-mt-24 before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-['']"

type Ref = { label: string; url: string }

function CiteMark({ n, label }: { n: number; label?: string }) {
  return (
    <sup className="ml-px relative group/cite">
      <a href={`#source-${n}`} aria-label={label ? `Source ${n}: ${label}` : `Source ${n}`} className={CITE_CLASS}>
        [{n}]
      </a>
      {label && (
        <span
          role="tooltip"
          className="pointer-events-none absolute right-[-0.5rem] bottom-full mb-1.5 z-20 w-max max-w-[16rem] border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)] px-2.5 py-1.5 text-left text-xs leading-snug tracking-normal font-normal opacity-0 translate-y-0.5 transition [@media(hover:hover)]:group-hover/cite:opacity-100 [@media(hover:hover)]:group-hover/cite:translate-y-0 [@media(hover:hover)]:group-focus-within/cite:opacity-100 [@media(hover:hover)]:group-focus-within/cite:translate-y-0"
        >
          <span className="opacity-55 tabular-nums mr-1">{n}.</span>
          {label}
        </span>
      )}
    </sup>
  )
}

// Where the last sentence in a run of text starts, so a citation highlights just the claim it backs.
const SENTENCE_BREAK = /[.!?]["”’)]?\s+(?=["“‘(A-Z])/g

/**
 * Turns `[n]` markers in history text into superscript links to the matching source. The
 * sentence each marker follows is wrapped in `cite-n` so a source's back link lands on, and
 * highlights, the phrase it supports (nested spans when one phrase cites several sources).
 */
function withCitations(text: string, seen: Set<number>, refs: Ref[]): React.ReactNode[] {
  const out: React.ReactNode[] = []
  const re = /((?:\[\d+\])+)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const chunk = text.slice(last, m.index)
    let cut = 0
    for (const b of chunk.matchAll(SENTENCE_BREAK)) if ((b.index ?? 0) + b[0].length < chunk.length) cut = (b.index ?? 0) + b[0].length
    const lead = chunk.slice(0, cut)
    const phrase = chunk.slice(cut)
    const nums = [...m[1].matchAll(/\d+/g)].map((x) => Number(x[0]))
    if (lead) out.push(lead)
    let node: React.ReactNode = (
      <>
        {phrase}
        {nums.map((n) => (
          <CiteMark key={n} n={n} label={refs[n - 1]?.label} />
        ))}
      </>
    )
    for (const n of nums) {
      if (seen.has(n)) continue
      seen.add(n)
      node = (
        <span id={`cite-${n}`} className="scroll-mt-24 rounded-[0.2rem]">
          {node}
        </span>
      )
    }
    out.push(<span key={m.index}>{node}</span>)
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Source numbers the history actually cites. */
export function citedSources(text?: string) {
  return new Set([...(text ?? '').matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))
}

function Prose({ title, text, target, refs }: { title: string; text?: string; target?: number; refs?: Ref[] }) {
  const paras = toParagraphs(text, target)
  if (!paras.length) return null
  const seen = new Set<number>()
  return (
    <section>
      <h2 className={`${H2} mb-3`}>{title}</h2>
      {paras.map((p, i) => (
        <p key={i} className={`text-[0.95rem] leading-relaxed ${i ? 'mt-3' : ''}`}>
          {refs ? withCitations(p, seen, refs) : p}
        </p>
      ))}
    </section>
  )
}

export const AboutText = ({ entry }: { entry: EncyclopediaBag }) => <Prose title="About this design" text={entry.design?.blurb} />
export const HistoryText = ({ entry }: { entry: EncyclopediaBag }) => <Prose title="History" text={entry.history} target={9999} refs={entry.references ?? []} />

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
                <LabelWithArrow label={r.label} />
              </a>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** Keeps the ↗ glued to the label's last word so it never wraps onto a line by itself. */
function LabelWithArrow({ label }: { label: string }) {
  const cut = label.lastIndexOf(' ')
  return (
    <>
      {cut > 0 ? label.slice(0, cut + 1) : ''}
      <span className="whitespace-nowrap">
        {cut > 0 ? label.slice(cut + 1) : label} <span className="opacity-60">↗</span>
      </span>
    </>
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
