import { useMemo } from 'react'
// import { waitingStates } from '../stats' (used by the outlines, off for now)
import { ATLAS_MAX_ZOOM } from '../useZoom'
import type { AtlasData, AtlasOverlay, DrawContext } from '../types'

// About this many screen pixels apart before two stores merge into a cluster.
const CLUSTER_PX = 13

export type Cluster = { x: number; y: number; stores: string[] }

/** Greedy grid clustering in map units; cell size shrinks as the map zooms in. */
function cluster(d: AtlasData, cell: number): Cluster[] {
  const cells = new Map<string, Cluster>()
  for (const [n, [x, y]] of Object.entries(d.storePoints)) {
    const key = `${Math.floor(x / cell)},${Math.floor(y / cell)}`
    const c = cells.get(key)
    if (c) {
      c.x = (c.x * c.stores.length + x) / (c.stores.length + 1)
      c.y = (c.y * c.stores.length + y) / (c.stores.length + 1)
      c.stores.push(n)
    } else cells.set(key, { x, y, stores: [n] })
  }
  return [...cells.values()]
}

/**
 * The stores as this layer groups them at this zoom. Groups change on fixed
 * zoom levels (1x, 2x, 4x, 8x), not the exact zoom: regrouping at every wheel
 * step reshuffled most clusters and made them jump. Between levels the groups
 * hold still and just spread apart as the map zooms.
 */
export function useStoreGroups(data: AtlasData, scale: number, zoom: number) {
  const level = Math.pow(2, Math.floor(Math.log2(Math.max(1, zoom)) + 1e-9))
  return useMemo(() => cluster(data, CLUSTER_PX / (scale * level)), [data, scale, level])
}

const SOLO = new WeakMap<AtlasData, Map<string, number>>()
/**
 * The zoom at which each store stands as its own dot on the main map (from
 * then on, at every deeper grouping level), so a tour can zoom in just far
 * enough to see it. Stores that never split from a neighbor (two at the same
 * address) get Infinity.
 */
export function soloZoom(data: AtlasData): Map<string, number> {
  let m = SOLO.get(data)
  if (m) return m
  m = new Map()
  const levels = [1, 2, 4, 8, 16, 32, 64, 128]
  const alone = levels.map((level) => {
    const s = new Set<string>()
    for (const g of cluster(data, CLUSTER_PX / level)) if (g.stores.length === 1) s.add(g.stores[0])
    return s
  })
  for (const n of Object.keys(data.storePoints)) {
    let z = Infinity
    for (let i = levels.length - 1; i >= 0 && alone[i].has(n); i--) z = levels[i]
    m.set(n, z)
  }
  SOLO.set(data, m)
  return m
}

function Draw({ data, scale, zoom, inset, flyTo, openStore }: DrawContext) {
  const k = scale * zoom
  const groups = useStoreGroups(data, scale, zoom)
  // Off for now: the dashed red outline on states with stores but no bag yet.
  // const waiting = waitingStates(data)
  return (
    <g className="us-map-stores-in">
      {/* Off for now: states with stores but no bag yet, as a dashed red outline.
      <g className="pointer-events-none" fill="none" stroke="var(--tj-red)" strokeWidth={2 / k} strokeDasharray={`${4 / k} ${2.5 / k}`} strokeLinejoin="round">
        {waiting.map((r) => (
          <path key={r.id} d={r.d} />
        ))}
      </g>
      */}
      <g aria-hidden>
        {groups.map((g) => {
          if (g.stores.length === 1) {
            const n = g.stores[0]
            const st = data.stores.get(n)
            return (
              <g
                key={n}
                onClick={(e) => {
                  e.stopPropagation()
                  openStore(n, e)
                }}
                className="group/store cursor-pointer"
              >
                <title>{st ? `${st.name} #${n} · ${st.city}, ${st.state}. Click for its card.` : `Store #${n}`}</title>
                {/* A bigger invisible target, so the small dot is easy to click or tap. */}
                <circle cx={g.x} cy={g.y} r={11 / k} fill="transparent" />
                <circle
                  cx={g.x}
                  cy={g.y}
                  r={2.8 / k}
                  fill="var(--tj-ink)"
                  stroke="#fbf5e6"
                  strokeWidth={0.9 / k}
                  className="group-hover/store:fill-[var(--tj-red)]"
                />
              </g>
            )
          }
          const r = (5.5 + Math.log2(g.stores.length) * 1.7) / k
          const cities = [...new Set(g.stores.map((n) => data.stores.get(n)?.city).filter(Boolean))]
          return (
            <g
              key={g.stores[0]}
              className="cursor-zoom-in group/cluster"
              onClick={(e) => {
                e.stopPropagation()
                if (!inset) flyTo(g.x, g.y, Math.min(ATLAS_MAX_ZOOM, zoom * 2.5))
                else flyTo(g.x, g.y, 6)
              }}
            >
              <title>{`${g.stores.length} stores: ${cities.slice(0, 4).join(', ')}${cities.length > 4 ? '…' : ''}. Click to zoom in.`}</title>
              <circle cx={g.x} cy={g.y} r={r} fill="var(--tj-ink)" stroke="#fbf5e6" strokeWidth={1 / k} className="group-hover/cluster:fill-[var(--tj-red)]" />
              <text
                x={g.x}
                y={g.y}
                dy="0.35em"
                textAnchor="middle"
                fill="#fbf5e6"
                className="pointer-events-none font-[var(--tj-body)]"
                style={{ fontSize: (g.stores.length > 99 ? 6.5 : 7.5) / k, fontWeight: 700 }}
              >
                {g.stores.length}
              </text>
            </g>
          )
        })}
      </g>
    </g>
  )
}

const dot = (
  <svg aria-hidden width={8} height={8} viewBox="0 0 8 8" className="block shrink-0">
    <circle cx={4} cy={4} r={3} fill="var(--tj-ink)" stroke="#fbf5e6" strokeWidth={1} />
  </svg>
)

/** O1: every Trader Joe's store; nearby ones cluster until you zoom in. */
export const storesOverlay: AtlasOverlay = {
  id: 'stores',
  label: 'Stores',
  group: 'Stores',
  z: 32,
  icon: dot,
  Draw,
  legend: () => (
    <>
      <li className="flex items-center gap-2">
        <svg aria-hidden width={16} height={16} viewBox="0 0 16 16" className="block shrink-0">
          <circle cx={8} cy={8} r={7} fill="var(--tj-ink)" stroke="#fbf5e6" strokeWidth={1} />
          <text x={8} y={8} dy="0.35em" textAnchor="middle" fill="#fbf5e6" style={{ fontSize: 7, fontWeight: 700 }}>
            12
          </text>
        </svg>
        <span>Nearby stores; click to zoom</span>
      </li>
      {/* Off for now, with the outlines above: the "stores, no bag yet" row.
      <li className="flex items-center gap-2">
        <svg aria-hidden width={16} height={10} viewBox="0 0 16 10" className="block shrink-0">
          <rect x={1} y={1} width={14} height={8} fill="none" stroke="var(--tj-red)" strokeWidth={1.4} strokeDasharray="3 2" />
        </svg>
        <span>Stores, no bag yet ({waitingStates(d).length})</span>
      </li>
      */}
    </>
  ),
}
