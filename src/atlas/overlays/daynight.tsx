import { useEffect, useMemo, useState } from 'react'
import { geoAlbers, geoCircle, geoConicEqualArea, geoPath, type ConicProjection } from 'd3-geo'
import { useNightClock } from '../night'
import { antisolarPoint } from '../sun'
import type { AtlasData, AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

// geoAlbersUsa is three conics stitched together and only projects points,
// so the night is drawn through each of its parts separately: the lower 48's
// conic, and the Alaska and Hawaii insets' own, each cut to its own land.
// (Same set-up as d3-geo's geoAlbersUsa at scale 1300, translate 487.5, 305.)
const K = 1300
const X = 487.5
const Y = 305
const PARTS: { id: 'l48' | 'ak' | 'hi'; projection: ConicProjection }[] = [
  {
    id: 'l48',
    projection: geoAlbers().rotate([96, 0]).center([-0.6, 38.7]).parallels([29.5, 45.5]).scale(K).translate([X, Y]).clipExtent([[-60, -60], [1035, 670]]),
  },
  {
    id: 'ak',
    projection: geoConicEqualArea()
      .rotate([154, 0])
      .center([-2, 58.5])
      .parallels([55, 65])
      .scale(K * 0.35)
      .translate([X - 0.307 * K, Y + 0.201 * K])
      .clipExtent([[X - 0.425 * K, Y + 0.12 * K], [X - 0.214 * K, Y + 0.234 * K]]),
  },
  {
    id: 'hi',
    projection: geoConicEqualArea()
      .rotate([157, 0])
      .center([-3, 19.9])
      .parallels([8, 18])
      .scale(K)
      .translate([X - 0.205 * K, Y + 0.212 * K])
      .clipExtent([[X - 0.214 * K, Y + 0.166 * K], [X - 0.115 * K, Y + 0.234 * K]]),
  },
]
const PATHS = PARTS.map((p) => ({ id: p.id, path: geoPath(p.projection).digits(1) }))

// Circles around the middle of the night, innermost (darkest) last: the sun is
// below the horizon inside 90°, below 6° (civil twilight over) inside 84°,
// 12° (nautical) inside 78° and 18° (astronomical: full night) inside 72°.
// Stacked, they shade to about 20% at full night.
const BANDS: [number, number][] = [
  [90, 0.06],
  [84, 0.055],
  [78, 0.05],
  [72, 0.05],
]
const NIGHT_INK = '#1c2138'

/** The night's shapes in map units, per part of the map, for a moment. */
function nightPaths(at: number) {
  const center = antisolarPoint(new Date(at))
  return BANDS.map(([r, o]) => {
    const circle = geoCircle().center(center).radius(r).precision(1)()
    return { r, o, d: Object.fromEntries(PATHS.map((p) => [p.id, p.path(circle) ?? ''])) as Record<'l48' | 'ak' | 'hi', string> }
  })
}

const CLIPS = new WeakMap<AtlasData, Record<'l48' | 'ak' | 'hi', string>>()
/** Land outlines for each part: the lower 48 (and DC), Alaska, Hawaii. */
function landOf(data: AtlasData) {
  let c = CLIPS.get(data)
  if (!c) {
    const rs = data.map.regions
    c = {
      l48: rs.filter((r) => r.id !== 'AK' && r.id !== 'HI').map((r) => r.d).join(''),
      ak: rs.find((r) => r.id === 'AK')?.d ?? '',
      hi: rs.find((r) => r.id === 'HI')?.d ?? '',
    }
    CLIPS.set(data, c)
  }
  return c
}

/** The time the night is drawn for: now (ticking each minute), or the Open now layer's "Watch a day" clock. */
function useNightTime() {
  const { at } = useNightClock()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (at !== null) return
    setNow(Date.now())
    const t = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [at])
  // To the minute, so the shapes are only rebuilt when the minute changes.
  return Math.floor((at ?? now) / 60_000) * 60_000
}

function Draw({ data, inset, layers }: DrawContext) {
  const t = useNightTime()
  const bands = useMemo(() => nightPaths(t), [t])
  const land = landOf(data)
  const id = (p: string) => `atlas-daynight-${p}${inset ? '-inset' : ''}`
  // The close-up only shows the Northeast.
  // Under the Open now layer's dark wash the night needs more weight to show, so you can see which open stores are in daylight.
  const k = layers.has('night') ? 2.6 : 1
  const parts = inset ? (['l48'] as const) : (['l48', 'ak', 'hi'] as const)
  return (
    <g aria-hidden className="pointer-events-none" data-antisolar={antisolarPoint(new Date(t)).map((n) => n.toFixed(2)).join(',')}>
      {parts.map((p) => (
        <g key={p}>
          <clipPath id={id(p)}>
            <path d={land[p]} />
          </clipPath>
          <g clipPath={`url(#${id(p)})`} fill={NIGHT_INK}>
            {bands.map((b) => (b.d[p] ? <path key={b.r} d={b.d[p]} fillOpacity={b.o * k} /> : null))}
          </g>
        </g>
      ))}
    </g>
  )
}

/** G8: where it's night right now, with twilight at its edge; follows the Open now layer's clock. */
export const dayNightOverlay: AtlasOverlay = {
  id: 'daynight',
  label: 'Day & night',
  group: 'Fun things',
  z: 24,
  icon: (
    <svg aria-hidden width={12} height={12} viewBox="0 0 12 12" className="block shrink-0">
      <circle cx={6} cy={6} r={5} fill="none" stroke="var(--tj-ink)" strokeWidth={1} />
      <path d="M6 1 A5 5 0 0 1 6 11 Z" fill="var(--tj-ink)" />
    </svg>
  ),
  Draw,
  legend: () => <li className="normal-case tracking-normal font-normal italic">Night right now, with twilight at its edge.<Cite to="usno" /></li>,
}
