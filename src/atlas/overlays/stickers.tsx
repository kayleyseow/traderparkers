import { useMemo } from 'react'
import { CATALOG_INSET_STICKER, CATALOG_STICKER, MULTI_SPOTS, hash, inNeCrop, regionBoxes, type MapData } from '../../map/geometry'
import { calloutOverlaps, openWaterTests, type Placed } from '../../map/stickerLayout'
import type { EncyclopediaBag } from '../../types'
import type { AtlasData, AtlasOverlay, DrawContext } from '../types'

const BASE = import.meta.env.BASE_URL

type Sticker = Placed & { regionId: string; ax: number; ay: number }

const WATER = new WeakMap<MapData, ReturnType<typeof openWaterTests>>()
const water = (map: MapData) => {
  if (!WATER.has(map)) WATER.set(map, openWaterTests(map))
  return WATER.get(map)
}

/**
 * Where each bag's cutout goes: on its state, one per bag where a state has
 * several; crowded ones move out to open water with a leader line. Small
 * Northeast states also get a sticker in the inset.
 */
function layout(data: AtlasData, inset: boolean): Sticker[] {
  const boxes = regionBoxes(data.map)
  const placed = data.map.regions.flatMap((region): Sticker[] => {
    const list = data.bagsByRegion.get(region.id)
    // The state's current bag (a retired design only if nothing newer).
    const entry: EncyclopediaBag | undefined = list?.find((b) => !b.retired) ?? list?.[0]
    const box = boxes.get(region.id)
    if (!entry || !box) return []
    const [rx, ry] = region.centroid
    if (inset && !(inNeCrop(rx, ry) && Math.max(box.w, box.h) < 90)) return []
    const size = inset ? CATALOG_INSET_STICKER : CATALOG_STICKER
    if (!inset && list && list.length > 1 && list.every((b) => MULTI_SPOTS[b.id])) {
      return list.map((b) => {
        const [cx, cy] = MULTI_SPOTS[b.id]
        return { regionId: region.id, owned: { entry: b }, size, cx, cy, ax: cx, ay: cy, spot: false }
      })
    }
    return [{ regionId: region.id, owned: { entry }, size, cx: rx, cy: ry, ax: rx, ay: ry, spot: false }]
  })
  const w = water(data.map)
  calloutOverlaps(placed, inset ? w?.inset : w?.main, inset, data.map)
  return placed
}

function Draw({ data, scale, inset, zoom }: DrawContext) {
  const placed = useMemo(() => layout(data, inset), [data, inset])
  // Stickers keep their spots but shrink as the map zooms, so they stay about
  // the same size on screen (growing a little) and spread apart.
  const g = Math.pow(zoom, 0.8)
  const k = scale * zoom
  return (
    <>
      <g className="pointer-events-none" stroke="var(--tj-ink)" strokeWidth={0.7 / k} strokeDasharray={`${2 / k} ${1.5 / k}`} fill="var(--tj-ink)">
        {placed
          .filter((p) => p.spot)
          .map(({ regionId, owned, cx, cy, ax, ay }) => (
            <g key={`leader-${regionId}-${owned.entry.id}`}>
              <line x1={ax} y1={ay} x2={cx} y2={cy} />
              <circle cx={ax} cy={ay} r={1.3 / k} stroke="none" />
            </g>
          ))}
      </g>
      <g className="pointer-events-none" filter={`url(#${inset ? 'atlas-sticker-inset' : 'atlas-sticker'})`}>
        {placed.map(({ regionId, owned, size: full, cx, cy }) => {
          const size = full / g
          return (
          <image
            key={`sticker-${regionId}-${owned.entry.id}`}
            data-bag={owned.entry.id}
            href={`${BASE}bags/thumbs/${owned.entry.id}.webp`}
            x={cx - size / 2}
            y={cy - size / 2}
            width={size}
            height={size}
            preserveAspectRatio="xMidYMid meet"
            transform={`rotate(${(hash(owned.entry.id) % 21) - 10} ${cx} ${cy})`}
          />
          )
        })}
      </g>
    </>
  )
}

/** A cutout of each state's current bag stuck on the map. */
export const stickersOverlay: AtlasOverlay = {
  id: 'stickers',
  label: 'Bag stickers',
  group: 'Bags',
  z: 30,
  icon: (
    <svg aria-hidden width={12} height={14} viewBox="0 0 12 14" className="block shrink-0">
      <rect x={1.5} y={1.5} width={9} height={11} fill="#cc5f55" stroke="#fbf5e6" strokeWidth={1.4} transform="rotate(-8 6 7)" />
    </svg>
  ),
  Draw,
}
