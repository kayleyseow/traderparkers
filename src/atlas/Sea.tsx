import type { MapData } from '../map/geometry'

const BASE = import.meta.env.BASE_URL

// Open water only, in map units: water lining is clipped to these so the
// ripples follow the coasts but not the Canadian or Mexican land borders.
// They reach inland freely; the states are drawn on top.
const OCEANS = [
  // Pacific: west of the coast, below the Canadian line, above Mexico.
  'M0,0 L40,0 L40,30 L140,30 L140,380 L98,402 L60,470 L0,470 Z',
  // Gulf of Mexico: east of the Rio Grande round to Florida's west coast.
  'M478,610 L478,540 L540,470 L760,470 L800,520 L830,610 Z',
  // Atlantic: Florida's east coast up to Maine, south of New Brunswick (reaching
  // inland is fine; it stays east of the Great Lakes).
  'M790,610 L790,430 L835,330 L860,250 L885,205 L925,175 L945,130 L962,105 L975,95 L975,610 Z',
  // Around Hawaii.
  'M200,515 L345,515 L345,610 L200,610 Z',
]

// The sea's light blue wash covers the whole map behind the land (the lower
// 48, Alaska and Hawaii are drawn on top), so water reads all the way round,
// the Great Lakes included, while the paper still shows through. It reaches
// past the edges so panning or the road trip's extra room never shows a gap.
export const SEA_TINT_D = 'M-200,-200 H1175 V1100 H-200 Z'
export const SEA_TINT = { fill: '#7fb0d8', opacity: 0.3 }

// Each ripple: how far out from the coast (map units) and how strong.
const RIPPLES: [number, number][] = [
  [3, 0.5],
  [6.5, 0.38],
  [11, 0.26],
  [17, 0.15],
]

// Little engraved wave strokes, scattered in open water: [x, y, scale].
const WAVES: [number, number, number][] = [
  [14, 300, 1],
  [30, 345, 0.85],
  [18, 410, 1],
  [40, 445, 0.8],
  [545, 585, 1],
  [600, 548, 0.9],
  [665, 575, 1],
  [720, 545, 0.85],
  [905, 360, 1],
  [935, 300, 0.85],
  [950, 405, 0.9],
  [915, 480, 1],
  [955, 540, 0.85],
  [890, 585, 0.9],
  [360, 535, 0.85],
]

const wave = (x: number, y: number, s: number) =>
  `M${x},${y} q${2.5 * s},${-2.6 * s} ${5 * s},0 t${5 * s},0 M${x + 3 * s},${y + 3.4 * s} q${2.5 * s},${-2.6 * s} ${5 * s},0 t${5 * s},0`

/**
 * The atlas's sea: 1800s-style water lining along the coasts, engraved
 * wave strokes in open water, the ocean names, and a ship in the Atlantic.
 * Drawn under the states, on the main map only.
 */
export default function Sea({ map, zoom }: { map: MapData; zoom: number }) {
  const lw = 0.55 / Math.sqrt(zoom)
  // Names, waves and the ship grow only gently as the map zooms.
  const g = 1 / Math.pow(zoom, 0.75)
  return (
    <g aria-hidden className="pointer-events-none">
      <path d={SEA_TINT_D} fill={SEA_TINT.fill} fillOpacity={SEA_TINT.opacity} />
      <defs>
        <clipPath id="atlas-oceans">
          {OCEANS.map((d) => (
            <path key={d} d={d} />
          ))}
        </clipPath>
        {RIPPLES.map(([w], i) => (
          <mask key={w} id={`atlas-ripple-${i}`} maskUnits="userSpaceOnUse" x={-50} y={-50} width={1100} height={720}>
            <rect x={-50} y={-50} width={1100} height={720} fill="white" />
            <path d={map.nation} fill="none" stroke="black" strokeWidth={2 * w - 2 * lw} strokeLinejoin="round" />
          </mask>
        ))}
      </defs>
      <g clipPath="url(#atlas-oceans)">
        {RIPPLES.map(([w, o], i) => (
          <path key={w} d={map.nation} fill="none" stroke="var(--tj-ink)" strokeOpacity={o} strokeWidth={2 * w} strokeLinejoin="round" mask={`url(#atlas-ripple-${i})`} />
        ))}
      </g>
      <path
        d={WAVES.map(([x, y, s]) => wave(x, y, s * g)).join('')}
        fill="none"
        stroke="var(--tj-ink)"
        strokeOpacity={0.45}
        strokeWidth={lw * 1.2}
        strokeLinecap="round"
      />
      <g className="font-[var(--tj-body)]" fill="var(--tj-ink)" fillOpacity={0.55} style={{ fontStyle: 'italic', letterSpacing: '0.35em', fontWeight: 600 }}>
        <text x={11} y={330} transform="rotate(-90 11 330)" textAnchor="middle" style={{ fontSize: 9 * g }}>
          PACIFIC OCEAN
        </text>
        <text x={622} y={598} textAnchor="middle" style={{ fontSize: 9 * g }}>
          GULF OF MEXICO
        </text>
        <text x={963} y={330} transform="rotate(90 963 330)" textAnchor="middle" style={{ fontSize: 9 * g }}>
          ATLANTIC OCEAN
        </text>
      </g>
      <image
        href={`${BASE}decor/spots/scenes/sailing-boat-color.svg`}
        x={894 - 22 * g}
        y={442 - 22 * g}
        width={44 * g}
        height={44 * g}
        preserveAspectRatio="xMidYMid meet"
        opacity={0.9}
      />
    </g>
  )
}
