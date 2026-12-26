import type { ReactNode } from 'react'

export const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold'

/** A styled <details>: a small-caps line with a +/− that folds its contents away. */
export default function Disclosure({ title, children, className = '' }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={`group border-t border-dashed border-[var(--tj-ink)]/40 ${className}`}>
      <summary
        className={`${SMALL_CAPS} flex cursor-pointer list-none items-center justify-between gap-3 py-2 hover:text-[var(--tj-red)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] [&::-webkit-details-marker]:hidden`}
      >
        <span>{title}</span>
        <span aria-hidden className="inline-flex h-4 w-4 shrink-0 items-center justify-center border border-[var(--tj-ink)] text-[0.7rem] leading-none tracking-normal">
          <span className="group-open:hidden">+</span>
          <span className="hidden group-open:inline">−</span>
        </span>
      </summary>
      <div className="pb-3 font-[var(--tj-body)] text-[0.8rem] leading-snug">{children}</div>
    </details>
  )
}
