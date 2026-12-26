import { useMemo } from 'react'
import { hexPath, hexbin } from '../hexbin'
import { LegendRow } from '../legend'
import type { AtlasData, AtlasOverlay, DrawContext } from '../types'

// Gold reads against every view's reds and browns.
const HOT99 = '#f0a81c'
const HOT95 = '#f7d98a'
const COLD95 = '#8fa7b8'
const COLD99 = '#4f6f88'

const classify = (z: number) => (z > 2.58 ? HOT99 : z > 1.96 ? HOT95 : z < -2.58 ? COLD99 : z < -1.96 ? COLD95 : null)

function Draw({ data, scale, zoom }: DrawContext) {
  const { hexes } = useMemo(() => hexbin(data), [data])
  const k = scale * zoom
  const paths = useMemo(() => {
    const out = new Map<string, string>()
    for (const h of hexes) {
      const c = classify(h.z)
      if (c) out.set(c, (out.get(c) ?? '') + hexPath(h.x, h.y))
    }
    return out
  }, [hexes])
  return (
    <g aria-hidden className="pointer-events-none">
      {[...paths].map(([color, d]) => (
        <path key={color} d={d} fill={color} fillOpacity={0.9} stroke="var(--tj-ink)" strokeOpacity={0.6} strokeWidth={0.6 / k} />
      ))}
    </g>
  )
}

export function hotspotSummary(d: AtlasData) {
  const { hexes } = hexbin(d)
  return {
    hot99: hexes.filter((h) => h.z > 2.58).length,
    hot95: hexes.filter((h) => h.z > 1.96 && h.z <= 2.58).length,
    cold: hexes.filter((h) => h.z < -1.96).length,
    total: hexes.length,
  }
}

/** O12: hexagons where stores cluster more than chance would explain (Getis-Ord Gi*). */
export const hotspotsOverlay: AtlasOverlay = {
  id: 'hotspots',
  label: 'Hot spots',
  group: 'Store geography',
  z: 12,
  icon: (
    <svg aria-hidden width={12} height={13} viewBox="-6 -6.5 12 13" className="block shrink-0">
      <path d={hexPath(0, 0, 5.5)} fill={HOT99} stroke="var(--tj-ink)" strokeWidth={0.8} />
    </svg>
  ),
  Draw,
  legend: (d) => {
    const s = hotspotSummary(d)
    return (
      <>
        <LegendRow color={HOT99} label={`Hot spot, 99% (${s.hot99})`} />
        <LegendRow color={HOT95} label={`Hot spot, 95% (${s.hot95})`} />
        {s.cold > 0 && (
          <>
            <LegendRow color={COLD95} label="Cold spot, 95%" />
            <LegendRow color={COLD99} label="Cold spot, 99%" />
          </>
        )}
        <li className="normal-case tracking-normal font-normal italic">
          Getis-Ord Gi* on the hexagon store counts, each hexagon with its two rings of neighbors.{' '}
          {s.cold === 0 ? 'No cold spots: an empty area is the normal case, not a surprising one.' : ''}
        </li>
      </>
    )
  },
}
