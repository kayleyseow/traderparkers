import { useEffect, useState } from 'react'
import type { AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

const BASE = import.meta.env.BASE_URL
const OVERVIEW = `${BASE}data/atlas-population.webp`

// The image's color stops (scripts/build-atlas-population-map.mjs), for the key's scale.
const SCALE = 'linear-gradient(to right, rgba(240,168,28,0) 0%, rgba(240,168,28,0.35) 20%, rgba(226,120,40,0.6) 43%, rgba(200,16,46,0.78) 63%, rgba(120,14,30,0.88) 83%, rgba(42,31,20,0.92) 100%)'

// Past this zoom the sharper tiles take over from the overview (about 0.75 mi a pixel).
const TILES_FROM = 3
// The tiles are about 0.19 mi a pixel: fade them once zoomed in past where they blur.
const SHARP_UNTIL = 24

type TileIndex = { tile: number; res: number; tiles: string[] }
let indexPromise: Promise<TileIndex | null> | null = null
const loadIndex = () =>
  (indexPromise ??= fetch(`${BASE}data/atlas-population/index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<TileIndex>) : null))
    .catch(() => null))

/**
 * One sharp tile. Until it arrives, the overview shows through in its square
 * (a nested svg crops it), so zooming in never leaves a blank or doubled patch.
 */
function Tile({ x, y, size, id }: { x: number; y: number; size: number; id: string }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <>
      {!loaded && (
        <svg x={x} y={y} width={size} height={size} viewBox={`${x} ${y} ${size} ${size}`} overflow="hidden">
          <image href={OVERVIEW} x={0} y={0} width={975} height={610} preserveAspectRatio="none" />
        </svg>
      )}
      <image
        href={`${BASE}data/atlas-population/${id}.webp`}
        x={x}
        y={y}
        width={size}
        height={size}
        preserveAspectRatio="none"
        opacity={loaded ? 1 : 0}
        onLoad={() => setLoaded(true)}
      />
    </>
  )
}

function Draw(ctx: DrawContext) {
  const { data, scale, zoom, inset, viewId, view } = ctx
  const eff = scale * zoom
  const [index, setIndex] = useState<TileIndex | null>(null)
  const tiled = eff >= TILES_FROM && !!index
  useEffect(() => {
    if (eff >= TILES_FROM && !index) loadIndex().then(setIndex)
  }, [eff >= TILES_FROM])
  // Over the Plain map it's drawn as is; over a view's colored states it's
  // multiplied in, so it darkens where people live instead of muddying the colors.
  const plain = viewId === 'plain'
  const opacity = (plain ? 0.9 : 1) * Math.min(1, Math.sqrt(SHARP_UNTIL / eff))
  const clip = inset ? 'atlas-population-inset' : 'atlas-population'
  // The tiles in view, with a tile's margin so panning finds them already there.
  const visible: { id: string; x: number; y: number }[] = []
  if (tiled) {
    const t = index.tile
    const have = new Set(index.tiles)
    for (let j = Math.max(0, Math.floor(view.y / t) - 1); j <= Math.floor((view.y + view.h) / t) + 1; j++)
      for (let i = Math.max(0, Math.floor(view.x / t) - 1); i <= Math.floor((view.x + view.w) / t) + 1; i++)
        if (have.has(`${i}-${j}`)) visible.push({ id: `${i}-${j}`, x: i * t, y: j * t })
  }
  return (
    <g aria-hidden className="pointer-events-none">
      <clipPath id={clip}>
        <path d={data.map.nation} />
      </clipPath>
      <g clipPath={`url(#${clip})`} opacity={opacity} style={plain ? undefined : { mixBlendMode: 'multiply' }}>
        {tiled ? (
          visible.map((v) => <Tile key={v.id} id={v.id} x={v.x} y={v.y} size={index.tile} />)
        ) : (
          <image href={OVERVIEW} x={0} y={0} width={975} height={610} preserveAspectRatio="none" />
        )}
      </g>
    </g>
  )
}

/** Where Americans live: US Census 2020 people per square mile, from every census tract. */
export const populationOverlay: AtlasOverlay = {
  id: 'population',
  label: 'Population',
  group: 'The atlas',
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
      <span className="italic">People per square mile, 2020 Census, from every census tract. Clearest on the Plain view.<Cite to="census" /></span>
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
