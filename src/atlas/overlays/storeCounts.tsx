import { inNeCrop, regionBoxes, type MapData } from '../../map/geometry'
import { storeCount } from '../stats'
import type { AtlasOverlay, DrawContext } from '../types'

// Hand-placed label spots where a state's centroid sits badly (map units).
export const NUDGE: Record<string, [number, number]> = {
  FL: [810, 520],
  LA: [588, 470],
  MI: [668, 222],
  ID: [222, 175],
  CA: [96, 300],
  KY: [690, 318],
  VA: [790, 290],
  MD: [829, 252],
  NJ: [870, 222],
}

const BOXES = new WeakMap<MapData, ReturnType<typeof regionBoxes>>()
export const boxes = (map: MapData) => {
  if (!BOXES.has(map)) BOXES.set(map, regionBoxes(map))
  return BOXES.get(map)!
}

function Draw({ data, scale, zoom, inset }: DrawContext) {
  const k = scale * Math.min(zoom, 3)
  const b = boxes(data.map)
  return (
    <g aria-hidden className="pointer-events-none font-[var(--tj-body)]" style={{ fontWeight: 700, letterSpacing: '0.04em' }}>
      {data.map.regions.map((r) => {
        const n = storeCount(r.id, data)
        if (!n) return null
        const [x, y] = NUDGE[r.id] ?? r.centroid
        const box = b.get(r.id)
        const small = !box || Math.max(box.w, box.h) < 55
        // Small Northeast states are labeled in the close-up only.
        if (!inset && small && inNeCrop(x, y) && zoom < 2.5) return null
        if (inset && !inNeCrop(x, y)) return null
        return (
          <text
            key={r.id}
            x={x}
            y={y}
            dy="0.35em"
            textAnchor="middle"
            fill="var(--tj-ink)"
            stroke="#fbf5e6"
            strokeWidth={2.6 / k}
            paintOrder="stroke"
            strokeLinejoin="round"
            style={{ fontSize: 10 / k }}
          >
            {n}
          </text>
        )
      })}
    </g>
  )
}

/** O7: each state's number of stores. */
export const storeCountsOverlay: AtlasOverlay = {
  id: 'counts',
  label: 'Store counts',
  group: 'Stores',
  z: 45,
  icon: (
    <span aria-hidden className="inline-block w-3 text-center font-bold text-[0.6rem] leading-none tracking-normal">
      #
    </span>
  ),
  Draw,
}
