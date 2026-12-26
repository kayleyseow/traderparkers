import type { AtlasOverlay, DrawContext } from '../types'

const BASE = import.meta.env.BASE_URL

// The image's color stops (scripts/build-atlas-population-map.mjs), for the key's scale.
const SCALE = 'linear-gradient(to right, rgba(240,168,28,0) 0%, rgba(240,168,28,0.35) 20%, rgba(226,120,40,0.6) 43%, rgba(200,16,46,0.78) 63%, rgba(120,14,30,0.88) 83%, rgba(42,31,20,0.92) 100%)'

function Draw(ctx: DrawContext) {
  const { data, scale, zoom, inset, viewId } = ctx
  const eff = scale * zoom
  // Over the Plain map it's drawn as is; over a view's colored states it's
  // multiplied in, so it darkens where people live instead of muddying the colors.
  const plain = viewId === 'plain'
  // About 1.5 miles a pixel: fade it once zoomed in past where it blurs.
  const opacity = (plain ? 0.9 : 1) * Math.min(1, Math.sqrt(12 / eff))
  const clip = inset ? 'atlas-population-inset' : 'atlas-population'
  return (
    <g aria-hidden className="pointer-events-none">
      <clipPath id={clip}>
        <path d={data.map.nation} />
      </clipPath>
      <image
        href={`${BASE}data/atlas-population.webp`}
        x={0}
        y={0}
        width={975}
        height={610}
        preserveAspectRatio="none"
        clipPath={`url(#${clip})`}
        opacity={opacity}
        style={plain ? undefined : { mixBlendMode: 'multiply' }}
      />
    </g>
  )
}

/** Where Americans live: US Census 2020 people per square mile, from every census tract. */
export const populationOverlay: AtlasOverlay = {
  id: 'population',
  label: 'Population',
  group: 'Geography',
  // Over the terrain and state colors, under the region tints, names and stores.
  z: 5,
  icon: (
    <svg aria-hidden width={14} height={10} viewBox="0 0 14 10" className="block shrink-0">
      <circle cx={4} cy={5} r={3.6} fill="#f0a81c" fillOpacity={0.55} />
      <circle cx={9.5} cy={4.5} r={3.2} fill="#c8102e" fillOpacity={0.8} />
      <circle cx={9.5} cy={4.5} r={1.3} fill="#2a1f14" />
    </svg>
  ),
  Draw,
  legend: () => (
    <li className="normal-case tracking-normal font-normal">
      <span className="italic">People per square mile, 2020 Census, from every census tract. Clearest on the Plain view.</span>
      <span aria-hidden className="mt-1 block h-2 w-full max-w-[11rem] border border-[var(--tj-ink)]/40" style={{ background: SCALE }} />
      {/* On the bar's log scale (10 to ~32,000): 100, 1k and 10k sit 29%, 57% and 86% along. */}
      <span className="relative mt-0.5 block h-3 w-full max-w-[11rem] text-[0.6rem] tabular-nums opacity-75">
        {(
          [
            ['10', 0],
            ['100', 28.6],
            ['1k', 57.1],
            ['10k', 85.7],
          ] as const
        ).map(([t, at]) => (
          <span key={t} className="absolute top-0" style={{ left: `${at}%`, transform: at ? 'translateX(-50%)' : undefined }}>
            {t}
          </span>
        ))}
      </span>
    </li>
  ),
}
