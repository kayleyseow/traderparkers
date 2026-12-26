import { useMemo } from 'react'
import { binOf } from '../stats'
import { hexPath, hexbin, type Hex } from '../hexbin'
import { Box, LegendRow } from '../legend'
import type { AtlasOverlay, DrawContext } from '../types'

const RAMP = ['#f1dca2', '#ddb36c', '#c4864a', '#9c5a32', '#5c2c18']
const UPPERS = [1, 3, 7, 15]
const LABELS = ['1', '2–3', '4–7', '8–15', '16+']

function Draw({ data, scale, zoom, inset }: DrawContext) {
  const { hexes } = useMemo(() => hexbin(data), [data])
  const k = scale * zoom
  const byClass = useMemo(() => {
    const out: string[] = RAMP.map(() => '')
    for (const h of hexes) if (h.count > 0) out[binOf(h.count, UPPERS)] += hexPath(h.x, h.y)
    return out
  }, [hexes])
  const empty = useMemo(() => hexes.filter((h) => h.count === 0).map((h) => hexPath(h.x, h.y)).join(''), [hexes])
  return (
    <g aria-hidden>
      <path d={empty} fill="rgba(251,245,230,0.55)" stroke="var(--tj-ink)" strokeOpacity={0.18} strokeWidth={0.4 / k} className="pointer-events-none" />
      {byClass.map((d, i) => (
        <path key={i} d={d} fill={RAMP[i]} stroke="var(--tj-ink)" strokeOpacity={0.5} strokeWidth={0.5 / k} className="pointer-events-none" />
      ))}
      {!inset && <HexTitles hexes={hexes} />}
    </g>
  )
}

// Invisible hit areas with a tooltip, only for hexagons that have stores.
function HexTitles({ hexes }: { hexes: Hex[] }) {
  return (
    <g>
      {hexes
        .filter((h) => h.count > 0)
        .map((h) => (
          <path key={`${h.q},${h.r}`} d={hexPath(h.x, h.y)} fill="transparent">
            <title>{`${h.count} store${h.count === 1 ? '' : 's'} in this hexagon`}</title>
          </path>
        ))}
    </g>
  )
}

/** O11: stores counted on a hexagon grid, an honest density picture. */
export const hexagonsOverlay: AtlasOverlay = {
  id: 'hexagons',
  label: 'Store hexagons',
  group: 'Store geography',
  z: 10,
  icon: (
    <svg aria-hidden width={12} height={13} viewBox="-6 -6.5 12 13" className="block shrink-0">
      <path d={hexPath(0, 0, 5.5)} fill="#c4864a" stroke="var(--tj-ink)" strokeWidth={0.8} />
    </svg>
  ),
  Draw,
  legend: () => (
    <>
      <li className="opacity-60">Stores per hexagon (about 50 miles across)</li>
      {LABELS.map((l, i) => (
        <LegendRow key={l} color={RAMP[i]} label={l} />
      ))}
      <LegendRow swatch={<Box style={{ background: 'rgba(251,245,230,0.55)' }} />} label="None" />
    </>
  ),
}
