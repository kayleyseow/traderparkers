import { useEffect } from 'react'
import { NOBAG } from '../../map/geometry'
import type { EncyclopediaBag } from '../../types'
import { timeline, useTimeline } from '../timeline'
import type { AtlasData, AtlasView } from '../types'
import { LegendRow } from '../legend'

// Oldest palest, newest deepest: a kraft-to-red run.
const RAMP = ['#efd9a8', '#e6b98a', '#db9672', '#cd735f', '#b8514c', '#9a2f37', '#6e1324']

/** A bag's release year as a number (the data allows "2019" or 2019). */
const yr = (b: EncyclopediaBag) => (b.year === undefined || b.year === null ? NaN : Number(b.year))

const yearsOf = (d: AtlasData) => {
  const ys = [...d.bagsByRegion.values()].flat().map(yr).filter(Number.isFinite)
  return { min: Math.min(...ys), max: Math.max(...ys) }
}
const colorFor = (y: number, d: AtlasData) => {
  const { min, max } = yearsOf(d)
  return RAMP[Math.round(((y - min) / Math.max(1, max - min)) * (RAMP.length - 1))]
}
/** The newest of a state's bags released by `upTo` (all years when null). */
const latest = (list: EncyclopediaBag[] | undefined, upTo: number | null) =>
  (list ?? [])
    .filter((b) => Number.isFinite(yr(b)) && (upTo === null || yr(b) <= upTo))
    .sort((a, b) => yr(b) - yr(a))[0]

/** V5: states shaded by bag release year, with a timeline to watch them fill in. */
export const yearsView: AtlasView = {
  id: 'years',
  label: 'Release year',
  fill: (r, d) => {
    const b = latest(d.bagsByRegion.get(r.id), timeline.get().year)
    return b ? colorFor(yr(b), d) : NOBAG.fill
  },
  interactive: (r, d) => (d.bagsByRegion.get(r.id)?.length ?? 0) > 0,
  describe: (r, d) => {
    const list = [...(d.bagsByRegion.get(r.id) ?? [])].sort((a, b) => yr(a) - yr(b))
    if (!list.length) return 'no bag yet'
    return list.map((b) => `${b.name} ${b.year}${b.retired ? ' (retired)' : ''}`).join(', ')
  },
  legend: (d) => <YearLegend data={d} />,
  finding: (d) => {
    const counts = new Map<number, number>()
    for (const b of [...d.bagsByRegion.values()].flat()) if (Number.isFinite(yr(b))) counts.set(yr(b), (counts.get(yr(b)) ?? 0) + 1)
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 2).sort((a, b) => a[0] - b[0])
    return `The big years were ${top.map(([y, n]) => `${y} (${n} bags)`).join(' and ')}. Press play to watch the map fill in.`
  },
}

function YearLegend({ data }: { data: AtlasData }) {
  const { year, playing } = useTimeline()
  const { min, max } = yearsOf(data)
  const shown = year ?? max
  // Play steps a year at a time from the start, stopping on the last year.
  useEffect(() => {
    if (!playing) return
    const t = window.setInterval(() => {
      const cur = timeline.get().year
      const next = cur === null || cur >= max ? min : cur + 1
      timeline.setYear(next)
      if (next >= max) timeline.setPlaying(false)
    }, 900)
    return () => window.clearInterval(t)
  }, [playing, min, max])
  // Leaving the view resets the timeline to all years.
  useEffect(() => () => {
    timeline.setPlaying(false)
    timeline.setYear(null)
  }, [])
  const count = [...data.bagsByRegion.values()].flat().filter((b) => yr(b) <= shown).length
  return (
    <>
      {[min, Math.round((min + max) / 2), max].map((y) => (
        <LegendRow key={y} color={colorFor(y, data)} label={y === max ? `${y} (newest)` : y === min ? `${y} (oldest)` : String(y)} />
      ))}
      <LegendRow color={NOBAG.fill} label={year === null ? 'No bag' : `No bag by ${shown}`} />
      <li className="mt-1 list-none normal-case tracking-normal font-normal">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!playing && (year === null || year >= max)) timeline.setYear(min)
              timeline.setPlaying(!playing)
            }}
            aria-label={playing ? 'Pause the timeline' : 'Play the timeline'}
            className="h-7 w-7 shrink-0 flex items-center justify-center border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[2px_2px_0_var(--tj-ink)] hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)]"
          >
            <svg aria-hidden viewBox="0 0 10 10" width={10} height={10} fill="currentColor">
              {playing ? <path d="M2 1h2v8H2zM6 1h2v8H6z" /> : <path d="M2 1l7 4-7 4z" />}
            </svg>
          </button>
          <input
            type="range"
            min={min}
            max={max}
            step={1}
            value={shown}
            onChange={(e) => {
              timeline.setPlaying(false)
              const y = Number(e.target.value)
              timeline.setYear(y >= max ? null : y)
            }}
            aria-label="Show bags released up to this year"
            aria-valuetext={`Up to ${shown}`}
            className="min-w-0 flex-1 accent-[var(--tj-red)]"
          />
        </div>
        <p className="mt-1 font-[var(--tj-body)] text-[0.8rem]">
          <strong className="text-[var(--tj-red)] text-base" style={{ fontFamily: 'var(--tj-script)' }}>
            {year === null ? 'All years' : `Up to ${shown}`}
          </strong>{' '}
          · {count} bag{count === 1 ? '' : 's'}
        </p>
      </li>
    </>
  )
}
