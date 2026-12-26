// Small inline SVG charts for By the numbers, in the RipleyChart's style:
// red marks, ink axis, 8px labels. No chart library.

const LABEL = { fontSize: 8, fill: 'var(--tj-ink)' } as const
const TITLE = { fontSize: 7.5, fill: 'var(--tj-ink)', fontStyle: 'italic', opacity: 0.75 } as const

/** Axis titles a chart can carry: under it (x) and turned up its left side (y). */
export type AxisTitles = { xTitle?: string; yTitle?: string }

/**
 * The svg for a chart of W x H, grown to fit its axis titles: the x title
 * centered under the plot (from `plotL` to `plotR`), the y title turned up the
 * left edge, centered on the plot's height (`plotT` to `plotB`).
 */
function Frame({
  W,
  H,
  label,
  xTitle,
  yTitle,
  plotL = 0,
  plotR = W,
  plotT = 0,
  plotB = H,
  children,
}: AxisTitles & { W: number; H: number; label: string; plotL?: number; plotR?: number; plotT?: number; plotB?: number; children: React.ReactNode }) {
  const ox = yTitle ? 11 : 0
  const oy = xTitle ? 11 : 0
  return (
    <svg viewBox={`0 0 ${W + ox} ${H + oy}`} className="mt-2 block w-full max-w-sm h-auto" role="img" aria-label={label}>
      <g transform={`translate(${ox} 0)`}>{children}</g>
      {xTitle && (
        <text x={ox + (plotL + plotR) / 2} y={H + oy - 1.5} textAnchor="middle" {...TITLE}>
          {xTitle}
        </text>
      )}
      {yTitle && (
        <text transform={`translate(7 ${(plotT + plotB) / 2}) rotate(-90)`} textAnchor="middle" {...TITLE}>
          {yTitle}
        </text>
      )}
    </svg>
  )
}

/** Horizontal bars, one row per item, the value written at the end of each bar. */
export function HBars({
  rows,
  label,
  labelW = 22,
  format = (v: number) => String(v),
  highlight,
  xTitle,
  yTitle,
}: AxisTitles & {
  rows: { key: string; label: string; value: number }[]
  label: string
  labelW?: number
  format?: (v: number) => string
  /** Rows drawn in ink instead of red. */
  highlight?: (key: string) => boolean
}) {
  const W = 220
  const ROW = 11
  const H = rows.length * ROW + 2
  const max = Math.max(...rows.map((r) => r.value), 1)
  // Room after the longest bar for its number.
  const span = W - labelW - 22
  return (
    <Frame W={W} H={H} label={label} xTitle={xTitle} yTitle={yTitle} plotL={labelW} plotR={labelW + span}>
      <line x1={labelW} x2={labelW} y1={0} y2={H} stroke="var(--tj-ink)" strokeWidth={0.8} />
      {rows.map((r, i) => {
        const w = Math.max(0.5, (r.value / max) * span)
        const y = 1 + i * ROW
        return (
          <g key={r.key}>
            <text x={labelW - 3} y={y + 7.5} textAnchor="end" {...LABEL} opacity={0.8}>
              {r.label}
            </text>
            <rect x={labelW} y={y + 1.5} width={w} height={ROW - 3} fill={highlight?.(r.key) ? 'var(--tj-ink)' : 'var(--tj-red)'} />
            <text x={labelW + w + 2.5} y={y + 7.5} {...LABEL} className="tabular-nums">
              {format(r.value)}
            </text>
          </g>
        )
      })}
    </Frame>
  )
}

/** Vertical columns of equal width, labeled at their edges (a histogram) or under each column (a timeline). */
export function Columns({
  values,
  label,
  edges,
  names,
  showValues = false,
  unit = '',
  yAxis = false,
  xTitle,
  yTitle,
}: AxisTitles & {
  values: number[]
  /** A left axis with ticks at 0, half way and the top, rounded. */
  yAxis?: boolean
  label: string
  /** Labels for the boundaries between columns (values.length - 1 of them). */
  edges?: string[]
  /** Labels under each column, in place of edges. */
  names?: string[]
  showValues?: boolean
  /** Written after the last edge label, e.g. "mi". */
  unit?: string
}) {
  const W = 220
  const H = 74
  const pad = { l: yAxis ? 16 : 2, r: 2, t: showValues ? 10 : 4, b: 13 }
  // With an axis, the top is a round number so its ticks read cleanly.
  const step = (m: number) => (m <= 10 ? 2 : m <= 50 ? 10 : m <= 200 ? 25 : m <= 500 ? 50 : 100)
  const top = Math.max(...values, 1)
  const max = yAxis ? Math.ceil(top / step(top)) * step(top) : top
  const cw = (W - pad.l - pad.r) / values.length
  const base = H - pad.b
  const sy = (v: number) => base - (v / max) * (base - pad.t)
  return (
    <Frame W={W} H={H} label={label} xTitle={xTitle} yTitle={yTitle} plotL={pad.l} plotT={pad.t} plotB={base}>
      {yAxis && (
        <g>
          <line x1={pad.l} x2={pad.l} y1={pad.t} y2={base} stroke="var(--tj-ink)" strokeWidth={0.8} />
          {[0, max / 2, max].map((t) => (
            <g key={t}>
              {t > 0 && <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke="var(--tj-ink)" strokeOpacity={0.12} />}
              <text x={pad.l - 2.5} y={sy(t) + 3} textAnchor="end" {...LABEL} opacity={0.7} className="tabular-nums">
                {Math.round(t)}
              </text>
            </g>
          ))}
        </g>
      )}
      {values.map((v, i) => (
        <g key={i}>
          <rect x={pad.l + i * cw + 0.8} y={sy(v)} width={cw - 1.6} height={base - sy(v)} fill="var(--tj-red)" />
          {showValues && v > 0 && (
            <text x={pad.l + (i + 0.5) * cw} y={sy(v) - 2} textAnchor="middle" {...LABEL} className="tabular-nums">
              {v}
            </text>
          )}
        </g>
      ))}
      <line x1={pad.l} x2={W - pad.r} y1={base} y2={base} stroke="var(--tj-ink)" strokeWidth={0.8} />
      {edges?.map((e, i) => (
        <text key={e} x={pad.l + (i + 1) * cw} y={H - 3} textAnchor="middle" {...LABEL} opacity={0.7}>
          {/* The axis title already names the unit. */}
          {i === edges.length - 1 && unit && !xTitle ? `${e} ${unit}` : e}
        </text>
      ))}
      {names?.map((n, i) => (
        <text key={n} x={pad.l + (i + 0.5) * cw} y={H - 3} textAnchor="middle" {...LABEL} opacity={0.7}>
          {n}
        </text>
      ))}
    </Frame>
  )
}

/** ShareBar's segment fills, in order, and the color of the share written on each. */
export const SHARE_FILLS = [
  ['var(--tj-red)', 'var(--tj-cream)'],
  ['var(--tj-kraft-deep)', 'var(--tj-ink)'],
  ['var(--tj-kraft)', 'var(--tj-ink)'],
  ['var(--tj-ink)', 'var(--tj-cream)'],
]

/** One bar split into shares, each share written on its segment when it's wide enough. Fill colors: SHARE_FILLS, in order. */
export function ShareBar({ parts, label }: { parts: { key: string; label: string; value: number }[]; label: string }) {
  const W = 220
  const H = 18
  const total = parts.reduce((a, p) => a + p.value, 0) || 1
  const fills = SHARE_FILLS
  let x = 0
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 block w-full max-w-sm h-auto" role="img" aria-label={label}>
      {parts.map((p, i) => {
        const w = (p.value / total) * W
        const x0 = x
        x += w
        const pct = Math.round((p.value / total) * 100)
        return (
          <g key={p.key}>
            <rect x={x0} y={2} width={w} height={14} fill={fills[i % fills.length][0]} stroke="var(--tj-cream)" strokeWidth={0.8} />
            {w > 26 && (
              <text x={x0 + w / 2} y={12} textAnchor="middle" fontSize={8} fill={fills[i % fills.length][1]} className="tabular-nums">
                {pct}%
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

type Series = { points: [number, number][]; ink?: boolean; dots?: boolean }

/**
 * Lines on shared axes, in RipleyChart's style: the first series in red, an
 * `ink` series dashed in ink (chance, or perfect equality). Log x on request.
 */
export function Lines({
  series,
  label,
  xTicks,
  yTicks,
  xLog = false,
  xUnit = '',
  yFormat = (v: number) => String(v),
  yMax,
  diagonal = false,
  xTitle,
  yTitle,
}: AxisTitles & {
  series: Series[]
  label: string
  xTicks: number[]
  yTicks: number[]
  xLog?: boolean
  /** Written after the last x tick, e.g. "mi". */
  xUnit?: string
  yFormat?: (v: number) => string
  yMax?: number
  /** A dashed ink line from corner to corner (the line of equality). */
  diagonal?: boolean
}) {
  const W = 220
  const H = 92
  const pad = { l: 24, r: 8, t: 6, b: 16 }
  const fx = (x: number) => (xLog ? Math.log10(x) : x)
  const all = series.flatMap((s) => s.points)
  const x0 = Math.min(...all.map(([x]) => fx(x)), ...xTicks.map(fx))
  const x1 = Math.max(...all.map(([x]) => fx(x)), ...xTicks.map(fx))
  const y1 = yMax ?? Math.max(...all.map(([, y]) => y), ...yTicks)
  const sx = (x: number) => pad.l + ((fx(x) - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r)
  const sy = (y: number) => pad.t + ((y1 - y) / (y1 || 1)) * (H - pad.t - pad.b)
  const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join('')
  return (
    <Frame W={W} H={H} label={label} xTitle={xTitle} yTitle={yTitle} plotL={pad.l} plotR={W - pad.r} plotT={pad.t} plotB={sy(0)}>
      <line x1={pad.l} x2={W - pad.r} y1={sy(0)} y2={sy(0)} stroke="var(--tj-ink)" strokeWidth={0.8} />
      <line x1={pad.l} x2={pad.l} y1={pad.t} y2={sy(0)} stroke="var(--tj-ink)" strokeWidth={0.8} />
      {yTicks.map((t) => (
        <g key={t}>
          {t > 0 && <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke="var(--tj-ink)" strokeOpacity={0.15} />}
          <text x={pad.l - 3} y={sy(t) + 3} textAnchor="end" {...LABEL} opacity={0.7}>
            {yFormat(t)}
          </text>
        </g>
      ))}
      {xTicks.map((t, i) => (
        <text key={t} x={sx(t)} y={H - 4} textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'} {...LABEL} opacity={0.7}>
          {i === xTicks.length - 1 && xUnit ? `${t} ${xUnit}` : t}
        </text>
      ))}
      {diagonal && <line x1={sx(x0)} y1={sy(0)} x2={sx(xTicks[xTicks.length - 1])} y2={sy(y1)} stroke="var(--tj-ink)" strokeOpacity={0.6} strokeDasharray="3 2" />}
      {series.map((s, i) => (
        <g key={i}>
          <path
            d={path(s.points)}
            fill="none"
            stroke={s.ink ? 'var(--tj-ink)' : 'var(--tj-red)'}
            strokeOpacity={s.ink ? 0.7 : 1}
            strokeWidth={s.ink ? 1.1 : 1.6}
            strokeDasharray={s.ink ? '3 2' : undefined}
          />
          {s.dots && s.points.map(([x, y]) => <circle key={x} cx={sx(x)} cy={sy(y)} r={1.6} fill={s.ink ? 'var(--tj-ink)' : 'var(--tj-red)'} />)}
        </g>
      ))}
    </Frame>
  )
}

/** A Moran scatter: each point a state, its value against its neighbors' average, with the slope (Moran's I) through the middle. */
export function Scatter({
  points,
  slope,
  label,
  highlight,
  xTitle,
  yTitle,
}: AxisTitles & { points: [string, number, number][]; slope: number; label: string; highlight?: string[] }) {
  const W = 220
  const H = 120
  const pad = { l: 16, r: 6, t: 6, b: 14 }
  const xs = points.map(([, x]) => x)
  const ys = points.map(([, , y]) => y)
  const xMin = Math.min(-1.5, ...xs)
  const xMax = Math.max(1.5, ...xs)
  const yMin = Math.min(-1.5, ...ys)
  const yMax = Math.max(1.5, ...ys)
  const sx = (x: number) => pad.l + ((x - xMin) / (xMax - xMin)) * (W - pad.l - pad.r)
  const sy = (y: number) => pad.t + ((yMax - y) / (yMax - yMin)) * (H - pad.t - pad.b)
  return (
    <Frame W={W} H={H} label={label} xTitle={xTitle} yTitle={yTitle} plotL={pad.l} plotR={W - pad.r} plotT={pad.t} plotB={H - pad.b}>
      <line x1={sx(xMin)} x2={sx(xMax)} y1={sy(0)} y2={sy(0)} stroke="var(--tj-ink)" strokeWidth={0.8} />
      <line x1={sx(0)} x2={sx(0)} y1={sy(yMax)} y2={sy(yMin)} stroke="var(--tj-ink)" strokeWidth={0.8} />
      <line x1={sx(xMin)} y1={sy(slope * xMin)} x2={sx(xMax)} y2={sy(slope * xMax)} stroke="var(--tj-red)" strokeWidth={1.2} strokeDasharray="3 2" />
      {points.map(([st, x, y]) => (
        <g key={st}>
          <circle cx={sx(x)} cy={sy(y)} r={1.8} fill={highlight?.includes(st) ? 'var(--tj-red)' : 'var(--tj-ink)'} fillOpacity={highlight?.includes(st) ? 1 : 0.55} />
          {highlight?.includes(st) && (
            <text x={sx(x) + (x > xMax - 1 ? -3 : 3)} y={sy(y) - 2.5} textAnchor={x > xMax - 1 ? 'end' : 'start'} {...LABEL}>
              {st}
            </text>
          )}
        </g>
      ))}
      {!xTitle && (
        <text x={W - pad.r} y={sy(0) + 9} textAnchor="end" {...LABEL} opacity={0.7}>
          state →
        </text>
      )}
      {!yTitle && (
        <text x={sx(0) + 3} y={pad.t + 6} {...LABEL} opacity={0.7}>
          neighbors ↑
        </text>
      )}
    </Frame>
  )
}
