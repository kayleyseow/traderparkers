import type { CSSProperties, ReactNode } from 'react'

/** One row of a Map Key legend: a swatch (color box or small icon) and its label. */
export function LegendRow({ color, swatch, label }: { color?: string; swatch?: ReactNode; label: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      {swatch ?? <Box style={{ background: color }} />}
      <span>{label}</span>
    </li>
  )
}

export function Box({ style }: { style?: CSSProperties }) {
  return <span aria-hidden style={style} className="inline-block h-3 w-4 shrink-0 border border-[var(--tj-ink)]" />
}

/** A continuous color ramp with labels under its ends (and middle). */
export function Ramp({ colors, labels }: { colors: string[]; labels: [string, string] | [string, string, string] }) {
  return (
    <li className="w-full">
      <span aria-hidden className="block h-2.5 w-full border border-[var(--tj-ink)]" style={{ background: `linear-gradient(to right, ${colors.join(', ')})` }} />
      <span className="mt-1 flex justify-between normal-case tracking-normal">
        {labels.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </span>
    </li>
  )
}
